# Dreamina by Ace Data Cloud for FastGPT

This independent community plugin uses an Ace Data Cloud application key to create a lip-synced video from a portrait and driving audio, then retrieve the original task. It is maintained by Ace Data Cloud and is not an official Dreamina or FastGPT plugin. The Dreamina APIs are currently Beta. [简体中文](https://github.com/AceDataCloud/DreaminaFastGPT/blob/main/README_zh_CN.md) · [Current pricing](https://platform.acedata.cloud/models)

## Quick start

1. Install the published `.pkg` through FastGPT plugin management when an administrator enables uploads, or use the official Marketplace after its separate review. A source repository or review PR is not a Marketplace listing.
2. Open [Ace Data Cloud Applications](https://platform.acedata.cloud/console/applications?utm_source=opensource&utm_medium=referral&utm_campaign=evergreen&utm_content=fastgpt_dreamina_key). In General application, copy an application API key or open **Manage Keys** to use an existing key. Ensure it has Dreamina video generation and task lookup access, and check its balance and limits.
3. Enter only the raw key in the plugin's secret field, without `Bearer`. Do not put it in a prompt, workflow input, screenshot or source control. Team and system installations may have separate credentials.
4. Use **Generate video** with public HTTP(S) URLs for a portrait and driving audio that you are authorized to use. Optional prompt, mask URLs and callback URL are forwarded to the API. Only use a callback endpoint you control. A generation may use Credits.
5. Save the returned task ID. Use **Retrieve task** with exactly one original task ID or trace ID, or **Retrieve tasks** with distinct task IDs. A lookup never submits another generation.

`pending` means no finished result is available. `succeeded` requires a finished task and a valid HTTPS video URL. `failed`, `incomplete` and `not_found` remain distinct. An empty lookup (`not_found`) can mean that the task does not exist or is not available yet; check the original task and application history before submitting again. The plugin does not automatically retry generation. The output excludes the original portrait and audio URLs from the task record.

FastGPT may store workflow inputs and outputs according to its own configuration. A shared application key is not a per-user identity boundary; administrators must control who can use it and access returned media. See [Privacy](https://github.com/AceDataCloud/DreaminaFastGPT/blob/main/PRIVACY.md) and the [Dreamina API contract](https://docs.acedata.cloud/openapi/dreamina.json).

## Development

Use Node.js 22+ and pnpm 10.28.2:

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run type-check
pnpm run build
pnpm run check
pnpm exec fastgpt-plugin pack --entry . --dist ./dist --output ./out
```
