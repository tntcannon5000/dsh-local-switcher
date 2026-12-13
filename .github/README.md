# Local Switcher for DeepSeek Harness

Use one model picker for your local inference servers. Add a port or a private network address for each server, find its models, then switch between them in chat. If two servers offer the same model, the server name tells them apart.

[Download the plugin](https://github.com/tntcannon5000/dsh-local-switcher/releases/latest) · [Setup guide](../SETUP.md) · [Report an issue](https://github.com/tntcannon5000/dsh-local-switcher/issues)

## Ask your coding agent to install it

Copy this into DSH or another coding agent and replace the example engines and ports with your own.

> Install the latest release of https://github.com/tntcannon5000/dsh-local-switcher in my active DeepSeek Harness profile. Verify the plugin .tgz against SHA256SUMS and follow SETUP.md. Connect NInfer on port 8000 and llama.cpp on port 8001. Discover their models and verify both appear in the picker. Keep my current default model and other settings intact.

## Set it up yourself

1. Download the plugin **.tgz** from [Releases](https://github.com/tntcannon5000/dsh-local-switcher/releases/latest). Keep the file in a stable location. The source archives are for developers.
2. In DSH, open **Plugins → Add plugin** and enter the full path to the downloaded file.
3. Open **Local Switcher → Add server**. Enter a name and a port like `8000` or an address like `192.168.1.20:8001`.
4. Choose **Find models** or enter a model ID manually. Check the context limit and request format, then **Save**.
5. Open the model picker in chat and choose a model under **Local Switcher**.

![Two example servers configured in DeepSeek Harness](settings.png)

## How it works

DSH streams directly to the selected server. Local Switcher discovers models through `GET /v1/models` and sends chats through `POST /v1/chat/completions`. You can set a display name, context length, output limit, image support and visibility for each model. Each server has its own request format, including OpenAI reasoning effort and llama.cpp Qwen template options.

Run your engines separately. For automatic model loading and unloading on a shared GPU, connect a server or router that manages that itself.

**Compatibility** — Tested with DSH 0.2.2-rc.5. Use trusted OpenAI-compatible endpoints on localhost or a private IP. The selected endpoint receives chat history and tool definitions. Servers must accept a placeholder bearer value of `local`. Check the [setup guide](../SETUP.md) for request formats, context limits and agent commands.

**Removal** — Choose another default model if needed, then use **Plugins → Local Switcher → Uninstall**. To forget saved addresses, clear the server rows and save before uninstalling. The plugin installs no background service.

## Development

Use Node.js 24.9 or later. Run `npm test` to check address validation, discovery and picker IDs. The release includes the compiled transport. To rebuild it, run `npm install --legacy-peer-deps` and `npm run build` in a clean checkout, then `npm pack` to create the DSH plugin archive. DSH provides the host peer dependencies.

The bundled OpenAI transport in `protocol.js` comes from `@earendil-works/pi-ai` 1.3.0 and retains its [MIT license](../PI-LICENSE.txt).
