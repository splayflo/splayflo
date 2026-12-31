# Put a sailboat on the water

You can make this picture in Muse with two files and no model calls. [Start Muse](../../README.md#run-muse-locally) and open a canvas.

![The coast and a sailboat feed one Compose node. Its output goes to Viewer.](workflow.svg)

## Add two layers

1. In your file manager, open `docs/first-canvas` in your local copy of SplayFlo. Drag [coast.webp](coast.webp) to an empty spot on the canvas. It becomes a **Media** card.
2. Drag the purple diamond on the right edge of the card to empty space. Type `Compose` in the search box and choose **Compose** under **Combine**. The first image forms the background.
3. Drop [sailboat.webp](sailboat.webp) in a different empty spot. Drag the new purple diamond to **Inputs** on the left of the same **Compose** card. The transparent area lets the coast show through.
4. Leave the frame at **16:9**. Drag from the diamond beside **Original image** on Compose to empty space. Search for `Viewer` and choose **Viewer** under **Output**.

You should see a cream sail to the right of the sun. If the boat disappears, check that **Inputs** lists `coast` first and `sailboat` second. If the result is out of view, use **Fit View**.

## Keep the canvas

Wait for the picture to appear, then open **Canvas settings** and choose **Sign out**. Leave the tab and server open until you see the sign-in form. [If a message interrupts sign-out](../recovery.md#if-sign-out-stops), follow the steps for that message.

Sign in again on the same installation. Both images, the connections and the finished picture should return. The [Muse guide](https://splayflo.ai/docs/muse/) covers more ways to work with layers.

The illustration and both 960 × 540 WebP files are original SplayFlo artwork under the [MIT License](../../LICENSE). The editable [SVG](workflow.svg) contains the source layers named `coast` and `sail`.
