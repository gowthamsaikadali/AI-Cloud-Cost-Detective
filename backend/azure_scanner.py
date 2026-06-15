import subprocess
import json
import shutil
import sys
import os
from typing import Any


class AzureCLIError(Exception):
    pass


def _find_az() -> str:
    """Find the az executable, checking PATH and common install locations."""
    # 1. shutil.which covers PATH correctly
    found = shutil.which("az")
    if found:
        return found

    # 2. Fallback: common install paths per OS
    if sys.platform == "win32":
        candidates = [
            r"C:\Program Files (x86)\Microsoft SDKs\Azure\CLI2\wbin\az.cmd",
            r"C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd",
            os.path.expanduser(r"~\AppData\Local\Programs\Azure CLI\wbin\az.cmd"),
        ]
    elif sys.platform == "darwin":
        candidates = [
            "/usr/local/bin/az",
            "/opt/homebrew/bin/az",
            "/usr/bin/az",
        ]
    else:
        candidates = [
            "/usr/bin/az",
            "/usr/local/bin/az",
            os.path.expanduser("~/.local/bin/az"),
            "/opt/az/bin/az",
        ]

    for path in candidates:
        if os.path.isfile(path):
            return path

    raise AzureCLIError(
        "Azure CLI not found on PATH or common install locations. "
        "Open a NEW terminal, run: az --version  — if that works, "
        "restart uvicorn from that same terminal so it inherits the correct PATH."
    )


_AZ_PATH: str | None = None


def _run_az(args: list[str]) -> Any:
    """Run an Azure CLI command and return parsed JSON output."""
    global _AZ_PATH
    if _AZ_PATH is None:
        _AZ_PATH = _find_az()

    try:
        result = subprocess.run(
            [_AZ_PATH] + args,
            capture_output=True,
            text=True,
            timeout=60,
            env={**os.environ},
        )
    except FileNotFoundError:
        _AZ_PATH = None
        raise AzureCLIError(
            "Azure CLI executable disappeared. Restart uvicorn from a terminal where 'az --version' works."
        )
    except subprocess.TimeoutExpired:
        raise AzureCLIError("Azure CLI command timed out after 60 seconds")

    if result.returncode != 0:
        stderr = result.stderr.strip()
        if "az login" in stderr or "not logged in" in stderr.lower() or "please run" in stderr.lower():
            raise AzureCLIError("Not logged in to Azure. Run `az login` in your terminal first.")
        if "ResourceGroupNotFound" in stderr:
            raise AzureCLIError(f"Resource group not found: {stderr}")
        raise AzureCLIError(f"Azure CLI error: {stderr}")

    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError:
        raise AzureCLIError(f"Failed to parse Azure CLI output: {result.stdout[:200]}")


def get_resource_groups() -> list[dict]:
    """Return list of resource groups with name and location."""
    raw = _run_az(["group", "list", "-o", "json"])
    return [
        {
            "name": rg["name"],
            "location": rg["location"],
            "tags": rg.get("tags") or {},
        }
        for rg in raw
    ]


def get_resources_in_group(resource_group: str) -> list[dict]:
    """Return all resources in a resource group, parsed and structured."""
    raw = _run_az(["resource", "list", "--resource-group", resource_group, "-o", "json"])

    resources = []
    for r in raw:
        resource = {
            "name": r.get("name", ""),
            "type": r.get("type", ""),
            "location": r.get("location", ""),
            "resource_group": r.get("resourceGroup", resource_group),
            "sku": _extract_sku(r.get("sku")),
            "kind": r.get("kind", ""),
            "tags": r.get("tags") or {},
            "id": r.get("id", ""),
        }
        resources.append(resource)

    return resources


def _extract_sku(sku: Any) -> str:
    """Extract a human-readable SKU string."""
    if sku is None:
        return ""
    if isinstance(sku, dict):
        parts = [sku.get("name", ""), sku.get("tier", ""), sku.get("size", "")]
        return " / ".join(p for p in parts if p)
    return str(sku)
