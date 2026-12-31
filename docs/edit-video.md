# Edit video in Muse

Connect a video, cut it on a timeline, and render an MP4 in your browser. You can use your own clips without connecting an AI provider.

## Make a cut

1. Drop a video onto the canvas. Drag a wire from its **Video** output to an empty spot and choose **Combine → Edit Video**. Connect each additional video separately to the same card.
2. Select **Open editor**. Press **Play edit** or drag the playhead. The preview starts muted. With the timeline focused, use the left and right arrows to step one frame at a time.
3. Put the playhead inside a clip and press **S** to split it. Drag a clip edge to trim it. For an exact cut, select the clip and enter the **Start frame** and **Frames** under **Timing**.
4. To layer two clips, add a **Video** track and move a clip above the other one. Use **Picture** to scale and position it. On a narrow screen, switch between **Media**, **Preview** and **Adjust**.
5. Choose **Render MP4**, then **Download MP4**. After you change the cut, **Download previous MP4** still gives you the earlier render. Render again to include the new changes.

**Mute preview** only affects listening. To change the exported sound, adjust the clip under **Audio** or mute its track. Use **Import audio** to add a separate recording.

## Choose a video tool

| Tool | When to use it |
| --- | --- |
| **Edit Video** | Trim, split, layer or mix clips. A new timeline starts with the first video’s size and frame rate. Muse fits later clips into that frame and adjusts their timing. |
| **Merge Video** | Join video without audio when the clips have matching dimensions and frame rates. Turn off **Seamless joins** and **Loop** to keep every frame. |

## If a cut won't play

- **Missing input.** Make the source available on this device and choose **Retry preview**. Each input must be a video your browser can decode. MP4 export also requires H.264 encoding support.
- **No frames left.** Older cuts can skip duplicate frames at joins or at the end of a loop. Try **Restore dropped frames** first. If Muse offers **Reset clip timing**, it clears that source’s trim and speed points. You can undo either change.
- **Earlier projects.** Saved source trims, speed curves and audio offsets still affect playback. The new inspector edits clips on the timeline and has no separate controls for those older source settings. Keep the original canvas when trying a different cut.
