# Proof Before Price

**Proof first. Price last.**

[![Proof Before Price: the cheapest bid was $29k; its real year one was $308k](assets/og/explore.png)](https://muthu4all.github.io/proof-before-price/explore/)

An open architecture for buying AI solutions by **Muthukumar Subramanian** (Agentic AI Architect · [linkedin.com/in/muthu4all](https://www.linkedin.com/in/muthu4all)).

When an agent can write an 80-page proposal in an hour, a proposal tells you very little. Proof Before Price asks every bidder for a working preview built on the buyer's own question, in the same metered sandbox. The buyer's harness scores every preview on a hidden test set nobody has seen, with the weights frozen before the bids arrive, and the price is read only after the scores lock.

- **Site:** https://muthu4all.github.io/proof-before-price/
- **Run the exam:** [explore/](https://muthu4all.github.io/proof-before-price/explore/): five bidders, 200 hidden tests; flip to price first and watch the cheapest bid win and cost the most
- **Industry walkthroughs:** [industries/](https://muthu4all.github.io/proof-before-price/industries/): customs documents, citizen letters, KYC, clinical coding and customer service, each with its own exam to run
- **Architecture definition (v0.1):** [architecture/](https://muthu4all.github.io/proof-before-price/architecture/)
- **Specification (draft v0.1):** [spec/](https://muthu4all.github.io/proof-before-price/spec/), with JSON Schemas in [`spec/schemas`](spec/schemas) and worked examples in [`spec/examples`](spec/examples)

## Five rules

1. **Exam before bids.** Criteria and weights are frozen and published, except the hidden set, before anyone bids.
2. **Hidden stays hidden.** The hidden set never leaves the buyer, is refreshed, and is checked for leakage.
3. **Same sandbox, same meter.** Run cost is measured, not quoted.
4. **Price read last.** Price is unsealed only after the proof scores are locked.
5. **The exam outlives the award.** It becomes the acceptance test, the regression suite and the basis for payment.

## The seven parts

| Part | What it is |
|---|---|
| **Problem Card** | The job in business terms: inputs, outputs, volume, the systems it must fit, data rules, and what a wrong answer costs by error type. |
| **The Exam** | A public preview question with a small sample, and a hidden test set the buyer keeps, heavy on hard and adversarial cases. Gates and weights are frozen before bids open. |
| **The Sandbox** | The same isolated, metered environment for every bidder: masked or synthetic data, the same time box, nothing leaves. |
| **The Scoreboard** | Accuracy by case type, a quality rubric, metered run cost, failure modes and the cost of wrong answers. Price stays sealed until the scores lock. |
| **The Award** | Shortlist, contract, purchase order and onboarding as today, plus an award record that answers "why did we pick it?" |
| **Paid Previews** | Shortlisted bidders get a small fixed fee, so good teams take part and nobody builds for free. |
| **Pay on Proof** | The exam becomes the go-live acceptance test and the regression suite, and part of the payment waits for live results to match it. |

## Specification

| Document | Schema | Example |
|---|---|---|
| Problem card | [`problem-card.schema.json`](spec/schemas/problem-card.schema.json) | [`kestova-customs-check.problem-card.json`](spec/examples/kestova-customs-check.problem-card.json) |
| Exam | [`exam.schema.json`](spec/schemas/exam.schema.json) | [`kestova-customs-check.exam.json`](spec/examples/kestova-customs-check.exam.json) |
| Scorecard | [`scorecard.schema.json`](spec/schemas/scorecard.schema.json) | [`kestova-customs-check.scorecard.json`](spec/examples/kestova-customs-check.scorecard.json) |
| Award record | [`award-record.schema.json`](spec/schemas/award-record.schema.json) | [`kestova-customs-check.award-record.json`](spec/examples/kestova-customs-check.award-record.json) |

Schemas follow JSON Schema 2020-12. Every example validates against its schema, and its numbers come from the same engine as the explorer.

## Check your own files against the spec

Write your document, name it `<anything>.<kind>.json`, and run:

```
pip install jsonschema
python spec/validate.py my-file.exam.json
```

It picks the schema from the file name (or pass `--schema spec/schemas/<name>.schema.json`), lists every problem with its path, and exits non-zero if anything fails. `python spec/validate.py --examples` checks the worked examples. Needs Python 3 and jsonschema 4 or newer.

## License

- Text, pages and figures: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Share and adapt with attribution. See [`LICENSE`](LICENSE).
- Code, JSON Schemas and examples: MIT. See [`LICENSE-CODE`](LICENSE-CODE).

## How to cite

Subramanian, M. (2026). *Proof Before Price: an architecture for buying AI solutions on proof* (v0.1). https://muthu4all.github.io/proof-before-price/

See [`CITATION.cff`](CITATION.cff).

## Contributing

Questions, critiques and proposals for the specification are welcome as GitHub issues or in Discussions. Every company, bidder and number in the examples and walkthroughs is illustrative. This repository is generated from the Atlas source; changes are made there and published here.

## Part of the Architecture Atlas

Named, specified architectures for the agent era, by Muthukumar Subramanian: https://muthu4all.github.io/

| | | |
|---|---|---|
| [The Compile-Once Enterprise](https://muthu4all.github.io/compile-once-enterprise/) | The LLM builds, code runs: models build tested programs once, plain code runs them | [repo](https://github.com/muthu4all/compile-once-enterprise) |
| [Proven Autonomy](https://muthu4all.github.io/proven-autonomy/) | An AI agent's freedom, proven per task from verified outcomes, scoped and revocable | [repo](https://github.com/muthu4all/proven-autonomy) |
| [Agent Motifs](https://muthu4all.github.io/agent-motifs/) | 25 small circuits that keep AI agents honest, each with an on/off simulation, plus System words for AI agents | [repo](https://github.com/muthu4all/agent-motifs) |
| [Load-Bearing](https://muthu4all.github.io/load-bearing/) | Survey existing apps before AI agents lean on them: ten checks, one verdict, a scanner and a Handover Pack | [repo](https://github.com/muthu4all/load-bearing) |
| [LIFT](https://muthu4all.github.io/lift-standard/) | An open standard for bringing AI into existing applications: Look, Identify, Fit, Tend, with a board record and 16 templates | [repo](https://github.com/muthu4all/lift-standard) |
| [The Legend](https://muthu4all.github.io/legend/) | Every concept in the Atlas, one address each: agents, patterns, architecture and system design, with a classic and an agent view |  |

If this is useful to you, a star on the repo helps other people find it. Questions, critiques and real-world cases are welcome in [Discussions](https://github.com/muthu4all/proof-before-price/discussions).
