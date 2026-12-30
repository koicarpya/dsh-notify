![DSH Notify bell with sound waves](preview.svg)

| State | Trigger | Exemptions |
|---|---|---|
| Waiting for you | Triggered when a task needs user approval, an answer, or a choice. | The same wait is not reminded twice; remaining chimes stop after handling, timeout, or cancellation; automatically approved requests do not trigger. |
| Task completed | Triggered when a task finishes normally and stays idle; consecutive turns remind only once at the final end. | User-initiated stop, intermediate turn endings, intermediate results of automatic continuation, and intermediate completions of subagents do not trigger; a task still waiting for user handling is not complete. |
| Task interrupted | Triggered when a task ends abnormally, such as an error, output limit, being blocked, or external cancellation. | A user clicking "Stop" does not trigger; transient retryable errors, isolated recoverable tool errors, and intermediate subagent errors do not trigger on their own. |
