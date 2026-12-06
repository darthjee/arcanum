# Flow

## Overview

Não há um runtime contínuo: o "fluxo" deste projeto é o ciclo de vida de uma skill sendo invocada pelo Claude Code.

1. O usuário digita `/skill-name` (com argumentos opcionais).
2. O Claude Code carrega o `SKILL.md` correspondente.
3. As instruções do `SKILL.md` são seguidas passo a passo, podendo referenciar e carregar arquivos markdown auxiliares conforme o cenário detectado.
4. Quando a skill precisa de lógica determinística (ex: ler/escrever arquivos, validar formato), ela invoca um script em vez de raciocinar sobre a tarefa em linguagem natural.
5. A skill termina ao completar todos os passos descritos, opcionalmente confirmando o resultado com o usuário.

## Spec lifecycle and flows

Some issues carry a spec: a design written in `docs/agents/specs/` before implementation starts, which governs that implementation and is folded back into `docs/agents` when the work is done. The pipeline spec is an artifact of the issue pipeline, not a permanent document. Its hub fields, `Status` vocabulary and `## Fold map` are defined in [Pipeline specs](specs.md#pipeline-specs); the runtime contract (pointer, resolver, dialogue, push guard, ordering, fold) is in [Spec Pipeline](architecture/spec-pipeline.md).

**Lifecycle.**

| Phase | Actor | Effect on `docs/agents/specs/` |
| --- | --- | --- |
| Split | `arcanum-split-issue` | Creates the spec issues and writes the `**Spec hub:**` pointer into them; the hub does not exist yet |
| Generation issue | implementation agent | Creates the hub and parts, and the index row |
| Enhancement issues | implementation agent | Refine the spec |
| Implementation issues | planning and fix agents | Read the hub as the technical source of truth |
| Fold issue | implementation agent | Folds the durable content into `docs/agents`, removes the spec and its index row |

The hub's `Status` (`Drafting`, `Ready`, `Implementing`) tracks these phases; see [Status](specs.md#status).

**The three flows.** When `/arcanum-split-issue` splits an issue that carries no pointer, it asks one question: whether this split writes a spec. There are three answers.

- **Flow A, specs first (`specs-first`):** a generation issue writes the initial spec, zero or more enhancement issues detail it, an implementation-split issue later runs a second, spec-driven split that creates the implementation issues from the finished spec, and a fold issue folds the spec into `docs/agents` and removes it.
- **Flow B, specs inline (`specs-inline`):** a generation issue, zero or more enhancement issues, one or more implementation issues created in the same split, and a fold issue.
- **Flow C, no spec (`none`):** implementation issues only, the classic split. It is the default.

In Flow A and Flow B the split labels each issue by type and links them with GitHub "blocked by" dependencies, so automation runs them in order (see [Blocked-by ordering](architecture/spec-pipeline.md#blocked-by-ordering)). Splitting an issue that already carries a pointer never asks the question: an implementation-split issue gets the spec-driven split, and any other pointer-carrying issue gets a Flow C split whose sub-issues inherit the pointer (see [Split reentrancy](architecture/spec-pipeline.md#split-reentrancy)).

**Where the question lives.** The question and its branching live in the skill and its script, which are versioned. Its default answer and the opt-out are config keys, and the repository split checklist is guidance only. The per-issue flow choice is derived from the artifacts rather than stored. See [The split's flow question](architecture/spec-pipeline.md#the-splits-flow-question).

> Folded from spec `docs/agents/specs/spec-first-split-flow/specs.md` by #946.
