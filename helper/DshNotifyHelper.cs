using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace DshNotifyHelper
{
    internal sealed class SoundJob
    {
        public string Id;
        public string Kind;
        public string SessionId;
        public int Volume;
    }

    internal sealed class CardItem
    {
        public string Id;
        public string Kind;
        public CardForm Form;
    }

    /// <summary>Owns the native reminder cards, the foreground check and the sound queue.</summary>
    internal sealed class Controller : ApplicationContext
    {
        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);

        private readonly string dshProcessName;
        private readonly System.Windows.Forms.Timer timer;
        private readonly Queue<string> inbox = new Queue<string>();
        private readonly object inboxLock = new object();
        private readonly List<CardItem> cards = new List<CardItem>();
        private readonly List<SoundJob> sounds = new List<SoundJob>();
        private SoundPlayer player;
        private Stream currentStream;
        private SoundJob currentJob;
        private DateTime soundEndAt;
        private bool stopped;
        private static readonly string LogFile = Path.Combine(Path.GetTempPath(), "dsh-notify-helper.log");

        private static void Log(string message)
        {
            try { File.AppendAllText(LogFile, DateTime.Now.ToString("o") + " " + message + Environment.NewLine); } catch { }
        }

        public Controller(string dshExe)
        {
            string name = string.IsNullOrEmpty(dshExe) ? "" : Path.GetFileNameWithoutExtension(dshExe);
            if (name.IndexOf("DeepSeek", StringComparison.OrdinalIgnoreCase) < 0) name = "DeepSeek Harness";
            dshProcessName = name;

            Thread reader = new Thread(ReadLoop);
            reader.IsBackground = true;
            reader.Start();

            timer = new System.Windows.Forms.Timer();
            timer.Interval = 100;
            timer.Tick += OnTick;
            timer.Start();
            Log("started dshProcessName=" + dshProcessName);
        }

        private void ReadLoop()
        {
            try
            {
                string line;
                while ((line = Console.In.ReadLine()) != null)
                {
                    lock (inboxLock) inbox.Enqueue(line);
                }
            }
            catch
            {
                // Fall through to shutdown.
            }
            lock (inboxLock) inbox.Enqueue("__eof__");
        }

        private void OnTick(object sender, EventArgs e)
        {
            if (stopped) return;
            try
            {
                string line = null;
                do
                {
                    lock (inboxLock)
                    {
                        if (inbox.Count > 0) line = inbox.Dequeue();
                        else line = null;
                    }
                    if (line == null) break;
                    if (line == "__eof__")
                    {
                        Log("stdin eof");
                        Shutdown();
                        return;
                    }
                    HandleLine(line);
                } while (true);

                // Returning to DSH closes cards, but deliberately does not stop
                // the already scheduled sound, which keeps the agreed rhythm.
                if (cards.Count > 0 && IsDshForeground()) CloseAllCards();
                AdvanceAudio();
            }
            catch (Exception ex)
            {
                // A reminder failure must never terminate the helper.
                Log("tick error: " + ex.ToString());
            }
        }

        private void HandleLine(string line)
        {
            if (string.IsNullOrEmpty(line)) return;
            Log("line op=" + line.Split('\t')[0]);
            string[] p = line.Split(new char[] { '\t' }, StringSplitOptions.None);
            if (p[0] == "notify" && p.Length >= 6 && !string.IsNullOrEmpty(p[1]))
            {
                string kind = p[2];
                if (kind != "waiting" && kind != "completed" && kind != "interrupted") return;
                string summary = "";
                try { summary = Encoding.UTF8.GetString(Convert.FromBase64String(p[3])); } catch { summary = ""; }
                int volume;
                if (!int.TryParse(p[5], out volume)) volume = 80;
                HandleNotify(p[1], kind, summary, p[4], volume);
            }
            else if (p[0] == "resolve" && p.Length >= 2)
            {
                ResolveWaiting(p[1]);
            }
            else if (p[0] == "quit")
            {
                Shutdown();
            }
        }

        private void HandleNotify(string id, string kind, string summary, string sessionId, int volume)
        {
            bool foreground = IsDshForeground();
            Log("notify id=" + id + " kind=" + kind + " foreground=" + foreground + " volume=" + volume);
            if (!foreground) AddCard(id, kind, summary);

            if (volume > 0)
            {
                SoundJob job = new SoundJob();
                job.Id = id;
                job.Kind = kind;
                job.SessionId = sessionId;
                job.Volume = volume;
                sounds.Add(job);
            }
        }

        private bool IsDshForeground()
        {
            IntPtr hwnd = GetForegroundWindow();
            if (hwnd == IntPtr.Zero) return false;
            uint pid;
            GetWindowThreadProcessId(hwnd, out pid);
            if (pid == 0) return false;
            try
            {
                Process p = Process.GetProcessById((int)pid);
                return string.Equals(p.ProcessName, dshProcessName, StringComparison.OrdinalIgnoreCase);
            }
            catch
            {
                return false;
            }
        }

        private static string TitleFor(string kind)
        {
            if (kind == "waiting") return "等待处理";
            if (kind == "completed") return "任务完成";
            return "任务中断";
        }

        private static Color AccentFor(string kind)
        {
            if (kind == "waiting") return Color.FromArgb(242, 184, 75);
            if (kind == "completed") return Color.FromArgb(76, 195, 138);
            return Color.FromArgb(255, 107, 107);
        }

        private void AddCard(string id, string kind, string summary)
        {
            while (cards.Count >= 3) CloseCard(cards[0]);
            CardItem item = new CardItem();
            item.Id = id;
            item.Kind = kind;
            item.Form = new CardForm(TitleFor(kind), summary, AccentFor(kind));
            CardItem captured = item;
            item.Form.FormClosed += delegate
            {
                cards.Remove(captured);
                LayoutCards();
            };
            cards.Add(item);
            LayoutCards();
            item.Form.Show();
            Log("card shown id=" + id + " visible=" + item.Form.Visible + " bounds=" + item.Form.Bounds);
        }

        private void LayoutCards()
        {
            Rectangle area;
            try { area = Screen.PrimaryScreen.WorkingArea; }
            catch { return; }
            int width = 420;
            int height = 104;
            int gap = 10;
            int x = area.Right - width - 20;
            int y = area.Bottom - 20;
            for (int i = cards.Count - 1; i >= 0; i -= 1)
            {
                CardForm form = cards[i].Form;
                if (form.IsDisposed) continue;
                y -= height;
                form.Location = new Point(x, y);
                y -= gap;
            }
        }

        private void CloseCard(CardItem item)
        {
            try { if (item != null && item.Form != null && !item.Form.IsDisposed) item.Form.Close(); } catch { }
        }

        private void CloseAllCards()
        {
            for (int i = cards.Count - 1; i >= 0; i -= 1) CloseCard(cards[i]);
        }

        private void ResolveWaiting(string id)
        {
            for (int i = cards.Count - 1; i >= 0; i -= 1)
            {
                if (cards[i].Id == id) CloseCard(cards[i]);
            }
            for (int i = sounds.Count - 1; i >= 0; i -= 1)
            {
                if (sounds[i].Id == id) sounds.RemoveAt(i);
            }
            if (currentJob != null && currentJob.Id == id)
            {
                StopCurrentSound();
            }
        }

        private void AdvanceAudio()
        {
            if (currentJob != null && DateTime.UtcNow >= soundEndAt) StopCurrentSound();
            while (currentJob == null && sounds.Count > 0)
            {
                SoundJob job = sounds[0];
                sounds.RemoveAt(0);
                if (job.Volume <= 0) continue;
                StartSound(job);
                break;
            }
        }

        private void StartSound(SoundJob job)
        {
            try
            {
                byte[] wav = ToneBuilder.Build(job.Kind, job.Volume);
                if (wav.Length == 0) return;
                currentStream = new MemoryStream(wav);
                player = new SoundPlayer(currentStream);
                player.Play();
                currentJob = job;
                soundEndAt = DateTime.UtcNow.AddMilliseconds(ToneBuilder.DurationMs(job.Kind) + 30);
            }
            catch
            {
                StopCurrentSound();
            }
        }

        private void StopCurrentSound()
        {
            try { if (player != null) player.Stop(); } catch { }
            try { if (player != null) player.Dispose(); } catch { }
            try { if (currentStream != null) currentStream.Dispose(); } catch { }
            player = null;
            currentStream = null;
            currentJob = null;
        }

        private void Shutdown()
        {
            if (stopped) return;
            stopped = true;
            try { timer.Stop(); } catch { }
            StopCurrentSound();
            sounds.Clear();
            CloseAllCards();
            base.ExitThread();
        }
    }

    /// <summary>A borderless, always-on-top card that never takes keyboard focus.</summary>
    internal sealed class CardForm : Form
    {
        public CardForm(string title, string summary, Color accent)
        {
            AutoScaleMode = AutoScaleMode.None;
            ClientSize = new Size(420, 104);
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            TopMost = true;
            BackColor = Color.FromArgb(30, 32, 38);
            ForeColor = Color.White;
            Cursor = Cursors.Default;

            Panel bar = new Panel();
            bar.BackColor = accent;
            bar.Bounds = new Rectangle(0, 0, 4, 104);
            Controls.Add(bar);

            Label titleLabel = new Label();
            titleLabel.Text = title;
            titleLabel.AutoSize = false;
            titleLabel.Bounds = new Rectangle(22, 12, 330, 24);
            titleLabel.Font = new Font("Microsoft YaHei UI", 11F, FontStyle.Bold, GraphicsUnit.Point);
            titleLabel.ForeColor = accent;
            titleLabel.BackColor = Color.Transparent;
            Controls.Add(titleLabel);

            Label body = new Label();
            body.Text = summary;
            body.AutoSize = false;
            body.Bounds = new Rectangle(22, 39, 378, 54);
            body.Font = new Font("Microsoft YaHei UI", 9.25F, FontStyle.Regular, GraphicsUnit.Point);
            body.ForeColor = Color.FromArgb(225, 229, 236);
            body.BackColor = Color.Transparent;
            body.UseMnemonic = false;
            Controls.Add(body);

            Button close = new Button();
            close.Text = "×";
            close.FlatStyle = FlatStyle.Flat;
            close.FlatAppearance.BorderSize = 0;
            close.BackColor = Color.FromArgb(30, 32, 38);
            close.ForeColor = Color.FromArgb(190, 196, 205);
            close.Font = new Font("Segoe UI", 13F, FontStyle.Regular, GraphicsUnit.Point);
            close.Bounds = new Rectangle(378, 4, 32, 28);
            close.TabStop = false;
            close.Cursor = Cursors.Hand;
            close.Click += delegate { Close(); };
            Controls.Add(close);
        }

        protected override bool ShowWithoutActivation
        {
            get { return true; }
        }

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                cp.ExStyle |= 0x08000000; // WS_EX_NOACTIVATE
                cp.ExStyle |= 0x00000080; // WS_EX_TOOLWINDOW
                return cp;
            }
        }
    }

    /// <summary>Builds short PCM melodies so the helper needs no external audio files.</summary>
    internal static class ToneBuilder
    {
        private sealed class Tone
        {
            public double Start;
            public double Freq;
            public double Dur;
            public Tone(double start, double freq, double dur)
            {
                Start = start;
                Freq = freq;
                Dur = dur;
            }
        }

        public static int DurationMs(string kind)
        {
            if (kind == "waiting") return 6600;
            if (kind == "completed") return 900;
            return 13200;
        }

        public static byte[] Build(string kind, int volume)
        {
            List<Tone> tones = new List<Tone>();
            if (kind == "waiting")
            {
                double[] starts = new double[] { 0.0, 3.0, 6.0 };
                for (int i = 0; i < starts.Length; i += 1)
                {
                    tones.Add(new Tone(starts[i], 659.25, 0.13));
                    tones.Add(new Tone(starts[i] + 0.14, 880.0, 0.2));
                }
            }
            else if (kind == "completed")
            {
                tones.Add(new Tone(0.0, 523.25, 0.13));
                tones.Add(new Tone(0.14, 659.25, 0.13));
                tones.Add(new Tone(0.28, 783.99, 0.3));
            }
            else if (kind == "interrupted")
            {
                for (int group = 0; group < 3; group += 1)
                {
                    for (int beat = 0; beat < 3; beat += 1)
                    {
                        tones.Add(new Tone(group * 6.0 + beat * 0.333, 330.0, 0.11));
                    }
                }
            }
            else
            {
                return new byte[0];
            }

            int sampleRate = 44100;
            int totalSamples = (int)(DurationMs(kind) / 1000.0 * sampleRate);
            float[] mix = new float[totalSamples];
            double gain = Math.Max(0, Math.Min(100, volume)) / 100.0;
            foreach (Tone tone in tones)
            {
                int start = (int)(tone.Start * sampleRate);
                int length = (int)(tone.Dur * sampleRate);
                for (int i = 0; i < length && start + i < totalSamples; i += 1)
                {
                    double x = (double)i / (double)length;
                    double env = Math.Min(1.0, x / 0.06) * Math.Min(1.0, (1.0 - x) / 0.15);
                    double t = (double)i / (double)sampleRate;
                    double wave = Math.Sin(2.0 * Math.PI * tone.Freq * t)
                        + 0.25 * Math.Sin(4.0 * Math.PI * tone.Freq * t);
                    mix[start + i] += (float)(wave * env * 0.22 * gain);
                }
            }

            using (MemoryStream ms = new MemoryStream())
            using (BinaryWriter w = new BinaryWriter(ms))
            {
                w.Write(Encoding.ASCII.GetBytes("RIFF"));
                w.Write(36 + totalSamples * 2);
                w.Write(Encoding.ASCII.GetBytes("WAVE"));
                w.Write(Encoding.ASCII.GetBytes("fmt "));
                w.Write(16);
                w.Write((short)1);
                w.Write((short)1);
                w.Write(sampleRate);
                w.Write(sampleRate * 2);
                w.Write((short)2);
                w.Write((short)16);
                w.Write(Encoding.ASCII.GetBytes("data"));
                w.Write(totalSamples * 2);
                for (int i = 0; i < totalSamples; i += 1)
                {
                    double clamped = Math.Max(-1.0, Math.Min(1.0, mix[i]));
                    w.Write((short)Math.Round(clamped * 32767.0));
                }
                w.Flush();
                return ms.ToArray();
            }
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            string dshExe = "";
            for (int i = 0; i < args.Length - 1; i += 1)
            {
                if (args[i] == "--dsh-exe") dshExe = args[i + 1];
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new Controller(dshExe));
        }
    }
}
