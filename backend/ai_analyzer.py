import os
import json
import re
import asyncio
from typing import Any
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = "gemini-2.5-flash"


def _build_prompt(resources: list[dict], resource_group: str) -> str:
    resource_summary = json.dumps(resources, indent=2)

    return f"""You are an expert Azure cloud cost optimization consultant.

Analyze the following Azure resources from resource group "{resource_group}" and identify cost issues.

RESOURCES:
{resource_summary}

Your task: Identify cost optimization opportunities across these categories:
1. Over-provisioned resources (VMs/DBs/App Services sized larger than typical needs)
2. Unused or idle resources (orphaned disks, unattached public IPs, idle load balancers)
3. Misconfigurations (wrong pricing tiers, missing auto-shutdown, no reserved instances)
4. Storage and logging waste (excessive retention, no lifecycle policies)

Respond ONLY with a valid JSON object — no markdown, no explanation outside the JSON.

JSON format:
{{
  "summary": "2-3 sentence executive summary of findings",
  "total_resources_analyzed": <number>,
  "issues": [
    {{
      "resource_name": "<name>",
      "resource_type": "<Azure resource type>",
      "issue_type": "over-provisioned | unused | misconfigured | storage-waste",
      "severity": "high | medium | low",
      "explanation": "Clear explanation of the problem",
      "fix_command": "az ... command to fix this issue"
    }}
  ],
  "estimated_savings": "<monthly savings estimate, e.g. $150–$300/month>",
  "recommendations": [
    "Top-level recommendation 1",
    "Top-level recommendation 2"
  ]
}}

If no issues found, return an empty issues array with an appropriate summary.
Be specific about resource names from the input. Write real, runnable az CLI commands.
"""


def _extract_json(raw_text: str) -> str:
    """Extract a JSON object from model output, handling markdown fences,
    preamble/postamble text, and other wrapping noise."""
    text = raw_text.strip()

    # Strip markdown code fences if present (```json ... ``` or ``` ... ```)
    if "```" in text:
        fence_match = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL | re.IGNORECASE)
        if fence_match:
            text = fence_match.group(1).strip()

    # If still not valid JSON, try to find the first '{' to last '}' span
    if not (text.startswith("{") and text.endswith("}")):
        brace_match = re.search(r"\{.*\}", text, re.DOTALL)
        if brace_match:
            text = brace_match.group(0)

    return text.strip()


async def analyze_resources(resources: list[dict], resource_group: str) -> dict[str, Any]:
    """Send resources to Gemini and return structured cost analysis."""
    if not GEMINI_API_KEY:
        raise ValueError(
            "GEMINI_API_KEY not set. Add it to your .env file."
        )

    genai.configure(api_key=GEMINI_API_KEY)
    model = genai.GenerativeModel(GEMINI_MODEL)

    prompt = _build_prompt(resources, resource_group)

    # Run synchronous Gemini call in thread pool to avoid blocking
    loop = asyncio.get_event_loop()
    response = await loop.run_in_executor(
        None,
        lambda: model.generate_content(
            prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=0.2,
                max_output_tokens=8192,
            ),
        ),
    )

    raw_text = (response.text or "").strip()

    if not raw_text:
        # Check if the response was cut off due to token limits / safety filters
        finish_reason = None
        try:
            finish_reason = response.candidates[0].finish_reason
        except Exception:
            pass
        print(f"[ai_analyzer] Empty response from Gemini. finish_reason={finish_reason}")
        return {
            "summary": "Gemini returned an empty response.",
            "total_resources_analyzed": len(resources),
            "issues": [],
            "estimated_savings": "Unable to estimate",
            "recommendations": ["Retry the analysis."],
            "_raw": "",
            "_finish_reason": str(finish_reason),
        }

    cleaned_text = _extract_json(raw_text)

    try:
        result = json.loads(cleaned_text)
    except json.JSONDecodeError as e:
        print(f"[ai_analyzer] JSON parse failed: {e}")
        print(f"[ai_analyzer] Raw output (first 2000 chars):\n{raw_text[:2000]}")
        result = {
            "summary": "Analysis completed but response parsing failed. Raw output logged.",
            "total_resources_analyzed": len(resources),
            "issues": [],
            "estimated_savings": "Unable to estimate",
            "recommendations": ["Review raw Gemini output for details."],
            "_raw": raw_text[:2000],
        }

    return result
