"""Where a block's model is, and where it will be in the built site.

A leading `/` starts at the docs root; anything else starts at the page's own
folder. `..` is allowed — models often sit beside the documentation rather than
inside it. A model must resolve inside `docs_dir` or the folder containing
`mkdocs.yml` so a page cannot read arbitrary files on the build machine.

A model the site will not otherwise have — outside docs_dir, or inside it but
excluded from the site (`exclude_docs:`, or a dot-folder such as `.models/`) —
is copied by the plugin under `_dbml/models/` or `_dbml/docs-models/`.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

EXTERNAL_PREFIX = "_dbml/models/"
DOCS_MODELS_PREFIX = "_dbml/docs-models/"


@dataclass(frozen=True)
class ResolvedModel:
    source: Path
    site_path: str
    # True when the plugin, not MkDocs, has to put the model into the site.
    external: bool


@dataclass(frozen=True)
class PathError:
    message: str


def resolve_model(
    model: str,
    page_src_uri: str,
    docs_dir: Path,
    project_dir: Path,
    *,
    served: Callable[[str], bool],
) -> ResolvedModel | PathError:
    """`served` says whether MkDocs puts a docs_dir file, by its path from
    docs_dir, into the site."""
    docs = docs_dir.resolve()
    project = project_dir.resolve()
    written = model.strip()

    base = (
        docs if written.startswith("/") else docs / PurePosixPath(page_src_uri).parent
    )
    # `resolve` follows symlinks, so a link inside the project that points out
    # of it is judged by where it actually leads.
    candidate = (base / written.lstrip("/")).resolve()

    in_docs = (
        candidate.relative_to(docs).as_posix()
        if candidate.is_relative_to(docs)
        else None
    )
    if candidate.is_relative_to(project):
        shown = candidate.relative_to(project).as_posix()
        copy_prefix = EXTERNAL_PREFIX
    elif in_docs is not None:
        shown = in_docs
        copy_prefix = DOCS_MODELS_PREFIX
    else:
        return PathError(
            f"`{written}` points outside the project and docs_dir, which a page may not reach"
        )

    if not candidate.is_file():
        return PathError(f"no model at `{shown}` (from `{written}`)")

    if in_docs is not None and served(in_docs):
        # MkDocs copies it into the site itself, at the same relative path.
        return ResolvedModel(candidate, in_docs, external=False)
    return ResolvedModel(candidate, copy_prefix + shown, external=True)


class ExternalModels:
    """The models one build has to copy into the site itself.

    `taken` is every path the site already has from docs_dir. A model is
    refused a path one of those holds, rather than silently overwriting it or
    being overwritten: two different files cannot both be at one URL.
    """

    def __init__(self, taken: set[str]) -> None:
        self._taken = taken
        self._by_site_path: dict[str, Path] = {}

    def add(self, model: ResolvedModel) -> PathError | None:
        if not model.external:
            return None
        if model.site_path in self._taken:
            return PathError(
                f"the site already has a file at `{model.site_path}`, so this model "
                "cannot be copied there"
            )
        self._by_site_path[model.site_path] = model.source
        return None

    def items(self) -> list[tuple[str, Path]]:
        return sorted(self._by_site_path.items())
