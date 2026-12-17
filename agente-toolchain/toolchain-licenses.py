#!/usr/bin/env python3
"""Write the license notices for the Rust toolchain /agente/ ships (rustc.wasm, wild.wasm and the
standard library), using the reference project's own generator (scripts/licenses.py of
rust-playground-inbrowser), limited to what we take from it: not its interface, not its crates.

Usage: toolchain-licenses.py <rust-playground-inbrowser checkout, built> <out.html>
"""

import importlib.util
import pathlib
import subprocess
import sys

KEEP = {"rustc", "wild", "sysroot"}


def configure_licenses(licenses, root):
    resolved_crates = pathlib.Path(root).resolve() / "crates"
    cargo_packages = licenses.cargo_packages
    components = licenses.components
    # Os pacotes npm da interface e as crates pré-compiladas não são distribuídos conosco.
    licenses.npm_packages = lambda: []
    licenses.cargo_packages = (
        lambda path, *args: []
        if pathlib.Path(path).resolve() == resolved_crates
        else cargo_packages(path, *args)
    )
    licenses.components = lambda: [c for c in components() if c[0] in KEEP]


def main(argv=None):
    argv = sys.argv if argv is None else argv
    root = pathlib.Path(argv[1]).resolve()
    spec = importlib.util.spec_from_file_location("licenses", root / "scripts/licenses.py")
    licenses = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(licenses)

    # O gerador pede metadados offline com todas as features, exigindo o cache completo de cada workspace.
    for workspace in (licenses.RUST, licenses.RUST / "library", licenses.WILD):
        subprocess.run([*licenses.CARGO, "fetch"], cwd=workspace, check=True)

    configure_licenses(licenses, root)
    sys.argv = [argv[0], argv[2]]
    licenses.main()


if __name__ == "__main__":
    main()
