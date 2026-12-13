# Local Switcher for DeepSeek Harness

Add trusted OpenAI-compatible inference servers to one group in the DSH model picker. The plugin uses DSH's existing chat, tool, streaming and cancellation support. It runs inside DSH. It does not install a daemon, create startup tasks, start engines, manage GPU memory or search your network.

## Ask an agent

> Install the latest release of https://github.com/tntcannon5000/dsh-local-switcher into my current DeepSeek Harness profile. Connect NInfer on 8000 and llama.cpp on 8001. Read SETUP.md in the package, discover their models, preserve my other settings and verify both in the model picker. Leave my default selection alone.

Replace the names and ports with the servers you actually have. Tell the agent if an endpoint needs a special reasoning format or has a known context limit.

## Install

Download the plugin .tgz and SHA256SUMS from the [latest release](https://github.com/tntcannon5000/dsh-local-switcher/releases/latest). Verify the archive against SHA256SUMS. Use Plugins → Add plugin and supply the absolute path of the .tgz. If working inside DSH, use plugin_manager with action install_bundle and the absolute archive path as target. Keep the archive in a stable location for DSH's package manager. The package includes the built host and client. No build, proxy setup or elevated privileges are needed. Package installation may download npm dependencies. Tested on DSH 0.2.2-rc.5.

If upgrading from the preview package `dsh-local-inference`, back up your profile and uninstall that package before enabling Local Switcher. Both use the same settings and provider IDs. Do not enable both together.

## Configure in DSH

1. Open Plugins → Local Switcher → Add server.
2. Enter a name and port such as 8000. You can also use localhost:8000, a private LAN address like 192.168.1.20:8001 or an HTTP(S) API base ending in /v1.
3. Select Find models. Expand a model to check its picker name, context length, maximum output, image input and visibility. Use Add manually if the engine has no model list. Models without a reported context start at 32,768 tokens. Confirm the actual server setting before long chats.
4. Save and select a model under Local Switcher. Refresh with Find models when an engine changes. It keeps previous entries and their customizations until you remove them.

**Request formats**

- OpenAI compatible works for ordinary chat completions without a reasoning control.
- OpenAI with reasoning sends reasoning_effort.
- llama.cpp · Qwen reasoning uses chat_template_kwargs for Qwen templates.
- Local model router passes DSH's existing OpenAI-style request settings to a compatible external switcher.

Connect only trusted servers. A chat sends its history and relevant tool definitions to the selected server. This version uses the placeholder bearer value local. Servers requiring real credentials are unsupported. Use an IP literal for LAN devices. Discovery requests GET /models relative to the API base and never follow redirects. Requests use POST /chat/completions with SSE. The same model ID can appear on different servers. Changing a server's address changes its picker IDs so reselect the intended model in old chats.

## Agent setup from a terminal

Use the DSH profile that owns the chat. On Windows the default desktop profile is %USERPROFILE%\.dsh\profiles\desktop. Use the actual DSH home if customized. Confirm that dsh-local-switcher is enabled in the profile's package.json. Run these commands from that profile directory with Node 24.9 or later. DSH's bundled Node also works.

~~~sh
node node_modules/dsh-local-switcher/wire.mjs --profile . --mode reasoning NInfer=8000
node node_modules/dsh-local-switcher/wire.mjs --profile . --mode llama --context 65536 --max 8192 "llama.cpp=8001"
node node_modules/dsh-local-switcher/wire.mjs --profile . Basalt=8002 Strata=192.168.1.20:8003
~~~

Only connect endpoints the user identified. The helper checks /models, merges by normalized address and writes only the plugin section of cordis.patch.yml. Use --check for a dry run. Each command applies the specified mode and limits to all models on the named endpoints. Repeating a command preserves model IDs and existing display names. Confirm the intended service names in a fresh chat and send a short test when authorized. If the running host has not refreshed its plugin list, reopen it when idle.

The plugin adds per-model compaction settings when DSH's default reserve would consume the entire window. Existing policies take priority. Very short contexts may not fit a tool-heavy chat even after compaction. Start a new chat or choose a lighter preset. Do not advertise a larger context than the server supports.

## Removal

Choose a different default model if needed. Use Plugins → Local Switcher → Uninstall. DSH may retain its own inactive settings. To forget the server list first, remove all rows and save, or run the following from the profile before uninstalling.

~~~sh
node node_modules/dsh-local-switcher/wire.mjs --profile . --clear
~~~

The plugin has no service or installer running outside DSH. Independently configured inference engines and routers remain under their owners' control.
