---
title: "Engine architecture"
sidebar:
  order: 2
---

Every agent engine keeps answering one question: what should happen next? loopctl splits that question between two pieces, with a strict border between them.

The engine core is the `LoopMachine`. It decides what happens next, and it never touches the network, never runs a tool, and never reads a clock, because it is pure data.

The driver is `BareLoop`. It executes whatever the core decided, which means calling the model, running your tools, and shrinking the conversation. Then it reads the result back and reports it.

This split has a name in the code: **sans-IO**, meaning without input or output. The core does no input or output at all.

```mermaid
flowchart LR
    core["THE CORE<br/>LoopMachine<br/>pure data, no network"]
    driver["THE DRIVER<br/>BareLoop<br/>executes the steps"]
    core -- "a step:<br/>'do this next?'" --> driver
    driver -- "the result:<br/>'here is what happened'" --> core
```

## Why split them

The split has three payoffs.

### You can test the core with no mocks

The core is plain data in, plain data out. So when you want to test whether it detects a loop after 3 identical tool results, you build a machine, feed it results, and read its decision.

You get no fake network, no waiting, and no unreliable tests.

### You can pause a run and resume it elsewhere

The core is pure data, so `serde` can serialize it to bytes and read it back later. You can pause an agent on one machine and resume it on another:

```rust
// Save: the machine is just data. Turn it into JSON, store it anywhere.
let machine = agent.into_machine();          // extracts the engine state
let saved = serde_json::to_string(&machine)?; // ...store `saved`...

// Later, elsewhere: restore the state into a fresh agent.
let machine: LoopMachine = serde_json::from_str(&saved)?;
let mut agent = BareLoop::from_machine(machine, config, client, tools);
```

### The engine works with any model provider

The core does not know which model it is talking to. The driver talks to the provider through one small trait, `ApiClient`, so you can swap OpenAI for a local Ollama model and the core is unaffected.

## The four steps

The core speaks a small language of exactly four steps. Each one has a matching method the driver uses to report back.

| Step (core decides) | Meaning | Driver does | Feedback (driver reports back) |
|---|---|---|---|
| `CallLLM { turn }` | "Ask the model now." | Send the conversation to the model | `machine.model_response(...)` |
| `CallTools { turn, calls }` | "Run these tool calls." | Execute each tool | `machine.tool_results(...)` |
| `Compact { reason }` | "Shrink the conversation first." | Rewrite history into something smaller | `machine.compaction_result(...)` or `machine.compaction_noop(...)` |
| `Done(outcome)` | "We're finished." | Wrap up and return | Nothing. The run is over. |

`LLM` means large language model, the AI model. `Compact` means shrink the conversation, and [Compaction](/engine/compaction/) explains how.

The driver's loop is this simple:

```rust
loop {
    match machine.next_step(policy) {
        MachineStep::CallLLM { turn } => self.handle_call_llm(turn).await?,   // ask model
        MachineStep::CallTools { turn, calls } => self.handle_call_tools(turn, &calls).await?,
        MachineStep::Compact { reason } => self.handle_compact(reason).await?,
        MachineStep::Done(outcome) => break,                                   // finished
    }
}
```

This is the real code shape, slightly simplified, and the driver lives in `src/engine/bare.rs`.

The core never stores settings such as "max 200 turns" or "context window is 32,000 tokens". The driver hands it a fresh `MachinePolicy` on every `next_step` call. That
small struct of numbers keeps the core pure data that serializes cleanly.

## Machine state

At any moment the core sits in exactly one state, and that state tracks what it is waiting for.

```rust
pub enum MachineState {
    Start,                    // ready to ask for the next step
    AwaitingModel { turn },   // asked the driver to call the model; waiting for the reply
    AwaitingTools { turn },   // asked the driver to run tools; waiting for results
    AwaitingCompaction,       // asked the driver to shrink history; waiting
    Terminal(MachineOutcome), // finished — accepts no further input, ever
}
```

Once your machine reaches `Terminal` it stays terminal forever. A machine that finished, was saved, and was restored still reports itself as finished.

## Outcomes

`MachineOutcome` records how a run ended, in four variants.

| Outcome | Meaning |
|---|---|
| `Completed { final_text }` | The model gave a final answer with no tool calls. Success. |
| `MaxTurnsExceeded` | Hit the turn limit. See `RunConfig::max_turns`, default 200. |
| `Cancelled` | Someone fired the cancel signal. A clean stop, not a failure. |
| `Failed { error }` | Something broke: network unavailable, context overflow, loop detected. |

## History and pending

The core holds the conversation in two separate lists, and this split explains most of loopctl's behavior.

| List | What lives there | When it changes |
|---|---|---|
| `history` | Messages from previous, successful runs | Only when a run finishes successfully, or when compaction rewrites everything |
| `pending` | The current run's messages: the user's input, each model reply, each tool result | Starts empty each run and grows during it. On cancel or failure the coherent prefix is salvaged into history and only the in-flight tail is dropped. Since 0.4.0. |

```mermaid
flowchart TD
    Start["run() starts"] --> Scratch["user input written to pending"]
    Scratch --> Work["model replies, tool results — all appended to pending"]
    Work --> Q{Run finished how?}
    Q -- "Success" --> Glue["pending is committed into history<br/>and kept for the next run"]
    Q -- "Failure or cancel" --> Toss["pending is discarded —<br/>history keeps only earlier successful runs"]
```

This matters when a run fails halfway. If the network fails on turn 7, the conversation stays usable.

Since 0.4.0 the completed turns are salvaged into history, so your next `run()` continues from them without the interrupted exchange. The model never sees a half-finished turn with a missing tool result, because providers reject such conversations.

One exception: compaction is the only operation that touches both lists at once. It merges `history + pending` into a new, shorter `history`, and it empties `pending`.

You can read the full explanation in [Compaction](/engine/compaction/), including why a run that compacts and then fails still keeps the compacted history, since compaction is a commit point.

## Who decides what

Keep this rule in mind while you read the rest of the knowledge base.

| Question | Answered by |
|---|---|
| What happens next? Model, tools, shrink, or stop. | The core: `LoopMachine` |
| How exactly to do it? HTTP, retries, running the tool. | The driver: `BareLoop` |
| When has the context grown too big? | The core: threshold plus emergency line |
| How to shrink it? | A pluggable `ContextCompactor`. Default: cut the middle, keep head and tail. |
| Should this tool call be allowed? | Hooks and middleware, if you install them |
| Is the model stuck in a loop? | The `DetectionManager`, if enabled |

The driver never decides turn order, compaction timing, or termination. That discipline is what makes the rest of the engine predictable.

## Next

- [Anatomy of a run](/start-here/anatomy-of-a-run/): one full run through the core and the driver.
- [The state machine](/engine/state-machine/): every rule the core follows, in detail.
- [The driver loop](/engine/driver-loop/): every job the driver does.
- [The principles section](/principles/sans-io/): [sans-IO](/principles/sans-io/) and [state machines](/principles/state-machines/) explained from scratch.
