# Models and providers

You can edit a canvas without a provider. Choose **Models & providers** on the disconnected canvas or in **Canvas settings** to search by task, model or service. Opening the list does not enable samples or start a run. **Defaults** shows which models Muse selects for new cards and helper actions. **Available** shows what your current account can use based on the server configuration. It cannot confirm your key, credit balance or price.

Open **Providers** to see how each service connects to Muse. **Configured** means the server has settings for that service. Check **Available** for models you can use. Anthropic has a server adapter and stays out of the model picker. Muse lists **OpenAI** with **No direct models yet**. When you select an OpenAI model through Vercel, OpenRouter or fal, that service handles the request and billing. Use the full ID shown in Muse. An `openai:` prefix or `LLM_PROVIDER=openai` cannot start a direct request.

- **Try the controls.** Use the [local quick start](../README.md) and choose **Use sample results**. The list switches to **Samples**. No live model answers these requests.
- **Start with one provider.** A Kie.ai key covers the media workflows below. Live requests send your inputs to the provider and can incur charges.
- **Use another service.** Configure only the hosts you want. A saved card keeps its selected model when you change defaults. If a provider is missing, choose a compatible model yourself. Muse never retries on a different service.

## Start with Kie

For the single-computer launcher, let your work finish syncing, [sign out](local-setup.md#sign-out-before-restarting) and wait for the sign-in form. Stop Muse. Make `KIE_API_KEY` available privately in the server environment. Keep it out of commands, the browser, source files and chat. From the same checkout, run

```sh
sh scripts/start-local.sh --kie
```

Append your existing port if it differs from 3001, for example `sh scripts/start-local.sh --kie 3101`. The launcher passes just the Kie key to the server. No provider keys go into the build. Automatic naming and Find objects stay off. You can rename a card and draw an area by hand.

| New card | Starting model |
| --- | --- |
| Image and Replace | `kie:nano-banana-2-1` |
| Video | `kie:grok-imagine-video-1-5-preview` |
| Sound | `kie:ai-music-api/sounds` |
| Music | `kie:ai-music-api/generate` |

For Image, you can also select `kie:minimax-h3-image`. Sound and Music appear in protected server-generation sessions. The standalone start uses server generation by default. Bridge mode omits both Kie audio models. In Replace, start with a PNG or JPEG and use **Draw area**. This integration does not provide Kie text generation, Chat, object detection or automatic naming. Tools such as upscaling use separate models. You can leave them disconnected.

**Check without submitting.** Open `/flow` with no mock query parameter. If you want to check live availability, turn off **Canvas settings → System Settings → Mock LLM**. Check **Models & providers → Available**, then add an Image card. Check for **Kie.ai · Nano Banana 2.1**. Hover over the model to see the full ID. Type an instruction and check that **Run** becomes available. Leave it unpressed. The server checks your selection again when you submit.

To go back to local samples, wait for any active jobs to finish. Sign out and stop Muse as before. Start it again without `--kie`, using your usual port, and choose **Use sample results**. Changing the mode does not cancel pending work. Accepted jobs can still contact their original provider.

## Choose defaults for new cards

These settings are for a server you start directly. The quick launcher uses its own defaults. Copy the full `host:model` ID from **Models & providers**. Set only the variables you want, restart the server and reload Muse. A model must support the new card's starting operation. An invalid starting model prevents startup and identifies the setting to correct or unset.

| Server variable | Card | Example |
| --- | --- | --- |
| `MUSE_IMAGE_MODEL` | Image | `kie:minimax-h3-image` |
| `MUSE_VIDEO_MODEL` | Video | `kie:grok-imagine-video-1-5-preview` |
| `MUSE_SOUND_MODEL` | Sound effects | `kie:ai-music-api/sounds` |
| `MUSE_TEXT_MODEL` | Text | `openrouter:openai/gpt-6-luna` |
| `MUSE_CHAT_MODEL` | Chat | `vercel:deepseek/deepseek-v4.1-flash` |

The local sample profile previews Kie media. A direct server with a Kie key also prefers Kie for new media unless you explicitly select fal. Existing fal setups without a Kie key keep their previous media defaults. The Music preset is separate from Sound. A Chat-only model cannot be used for a Text card.

## Choose helper actions

For a direct server with `LLM_PROVIDER=kie`, naming and object detection are off unless explicitly configured. The Kie setup above needs no helper service. These variables also work on other server profiles.

| Server variable | Action | If unset |
| --- | --- | --- |
| `MUSE_NAME_TEXT_MODEL` | Name a card from text | Default naming pair where supported |
| `MUSE_NAME_IMAGE_MODEL` | Name a card from an image | Default naming pair where supported |
| `MUSE_FIND_OBJECTS_MODEL` | Suggest regions in Replace | Off for Kie, otherwise `vercel:openai/gpt-6-luna` |
| `MUSE_REPLACE_MODEL` | Default editor for new Replace cards | `kie:nano-banana-2-1` when Kie is preferred, otherwise `fal:openai/gpt-image-2.6/flare` |

Set a helper variable to `off` to disable that action. An invalid helper selection blocks only the affected action. Automatic naming can send text or images to the chosen provider as you edit.

## Change the default without a key

Start with the [local quick start](../README.md) or [HTTPS setup](self-hosting.md). Keep `LLM_PROVIDER=mock` on the server and select **Use sample results** in Muse. This enables **Mock LLM** in the browser. The browser remembers its own choice. For example, opening `/flow?mockLlm=1` turns it on. Server mock mode keeps catalog discovery local. With only the browser switch on, the server can still contact configured hosts for model lists.

Reuse the Replace node and sample regions from the server guide. If starting locally, connect a small PNG to a new **Replace** node and select **Find objects**. In either case, check that the **Model** button shows **Kie.ai · Nano Banana 2.1**.

Once your work has synced, sign out, wait for the sign-in form and stop the server. Keep the same account, storage and port. For a local copy on a custom port, set `PORT` first. Use a clean server environment and run the following from the checkout root.

```sh
export LLM_PROVIDER=mock
export MUSE_FIND_OBJECTS_MODEL=off
export MUSE_REPLACE_MODEL=fal:openai/gpt-image-2.6/flare
bun --no-install run start
```

Reload the editor. The saved card should keep `kie:nano-banana-2-1` and its regions. Connect the PNG to a **new** Replace node. The **Model** button should show **fal · GPT Image 2.6 Flare** and **Find objects** should be disabled. Use **Draw area**, enter an instruction and select **Run** for a sample result in History. Mock output cannot tell you how well the live model will edit your image.

Both fal and Kie list Nano Banana 2.1 in the model picker. The **Model** button names the host first. To check the exact ID, hover over that button or open **Models & providers**. If the editor can no longer match a saved choice, it shows the original ID.

For detection without editing, set `MUSE_REPLACE_MODEL=off` and choose a compatible detection model such as `openrouter:openai/gpt-6-luna`. To restore a built-in default, remove its variable from the server environment.

## Check what can run

An authenticated request to `/api/llm/models?outputModality=text` or `/api/llm/models?outputModality=image` returns the operations reviewed for that output. The response includes the offered starting choice in `initialModel` and, for text, `initialChatModel` when available. It reports the server’s `providerMode` separately from the browser’s choice.

| Mode | Meaning |
| --- | --- |
| `mock-only` | The server allows only samples. Select **Use sample results** to enable them in Muse. |
| `unconfigured` | No provider key is set. You can keep editing locally or use samples. |
| `configured` | At least one host has a key. This does not verify its validity, balance or the availability of any specific model. |

An older server may omit this field. A failed request means the editor cannot verify that list. Select **Refresh models** to try again.

Check `museActionStatus` for each action. The values are `configured`, `off` and `invalid`. Under `operationSummaries`, `museActions` identifies the selected naming and detection operations and marks each compatible editor as `default` or `eligible`. Check `availability.state` before using an operation. A configured action can still be unavailable for this account, host or mode. The server checks the request again when you run it.

- **Naming** uses a 24-token output limit. The supported text choices are `vercel:meta/llama-3.1-8b` and `openrouter:meta-llama/llama-3.1-8b-instruct`. For images, choose `vercel:openai/gpt-6-luna` or `openrouter:openai/gpt-6-luna`. Image naming turns reasoning off. With no override, Gateway and mock use the Vercel pair, OpenRouter uses its own pair and other default hosts have no built-in naming pair.
- **Find objects** needs a text operation that accepts an image in a message. The editor checks the returned labels and boxes before using them.
- **Replace** sends the marked source first, followed by any reference images. The marked image counts toward the limit. The operation must support the original file format as output. For example, Kie Nano Banana 2.1 supports PNG and JPEG. For a WebP source, choose a compatible editor such as `fal:meta/muse-image`.

Changing the default leaves saved model choices alone. If a live Kie request asks for a full model ID on an older card, choose an explicit `host:model` in the picker before running it. A saved `openrouter:meta/muse-image` edit needs an explicit choice of a compatible model because that operation cannot guarantee the original output format. Already submitted jobs keep their original route.

## When an action is unavailable

You can keep working on the same canvas. Type a name directly or use **Draw area** in Replace. An image editor can run with a manually drawn area and an instruction. If only detection is configured, keep the suggested areas until an editor is available.

| What Muse reports | What to do |
| --- | --- |
| Disabled action or incompatible default | Ask the owner to check the action's setting above. After a server change, restart Muse and reload the editor. |
| Provider missing | The owner can configure the selected host on the server. Keep keys out of canvases and chat. |
| Permission missing | Ask the owner to check access for the current account and mode. An agent also needs [separate permission to execute on the canvas](agent-connections.md#review-or-remove-access). |
| Saved model unavailable | Keep the saved choice while you check setup, or deliberately choose another compatible model. Check the source format, reference count and settings first. |
| Model list unavailable | Use **Refresh models** when offered. Refreshing the list does not submit your work. |

If a request failed, check its existing status and History before trying again. An interrupted connection can hide an accepted job. Recover that result when possible. A new run can incur a separate charge.

For agents, call `model_catalog` on the same canvas in the intended mode. Use explicit mock mode for samples. A sample-only server cannot prepare a live generation or chat request. The `text` catalog includes notices for `nameText`, `nameImage` and `findObjects`. The `image` catalog covers `replace`. A missing model filter match can return an empty list with `notices.model`. Check each operation's availability as well. If the catalog itself is unavailable, refresh it before preparing another request. A suggested alternative still needs review and an explicit choice.

## Live providers

Live operations may send content to the selected host and incur charges. Keep credentials on the server. Set only the keys you intend to use. Host IDs map to `AI_GATEWAY_API_KEY` for `vercel`, `OPENROUTER_API_KEY` for `openrouter`, `FAL_KEY` for `fal`, `KIE_API_KEY` for `kie` and `ANTHROPIC_API_KEY` for `anthropic`. A configured key alone grants no permission to spend. Mock mode can demonstrate routing without keys.

### Direct server with optional Vercel naming

Use the [local](local-setup.md#switch-to-a-configured-start) or [HTTPS](self-hosting.md) server settings for your installation. Keep your existing account, storage, port and origin. For a direct start with a privately supplied `KIE_API_KEY`, set `LLM_PROVIDER=kie`. The other keys you supply can enable the corresponding hosts as well.

For example, to use Vercel for text naming, also provide `AI_GATEWAY_API_KEY` privately. Review your provider's current terms and billing before enabling this. These settings leave image naming and detection off.

```sh
export LLM_PROVIDER=kie
export MUSE_NAME_TEXT_MODEL=vercel:meta/llama-3.1-8b
export MUSE_NAME_IMAGE_MODEL=off
export MUSE_FIND_OBJECTS_MODEL=off
bun --no-install run start
```

The Vercel key also makes compatible Text and Chat models available. No particular price or free allowance is assumed. To switch text naming off, set `MUSE_NAME_TEXT_MODEL=off` and restart the server.

## Extend the list

For an already approved operation, check the [compatibility rules](../packages/models/src/contracts/routing/supportsMuseAction.ts) and set the corresponding variable. The node needs no code change. To add a new operation, first define its exact hosted contract, input limits, settings, encoder and output decoder. Verify the outgoing request and a rejected input against independent fixtures before adding it to the [reviewed registry](../packages/models/src/contracts/reviewed/reviewedContracts.ts). Naming additionally needs a budget review before a model can join the naming choices. Rebuild the editor and server together after changing contracts.
