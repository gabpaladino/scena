# Neutral Inbox prototype

This is the runnable reference for Scena’s approved Neutral review interface. It opens a sample artifact alongside the Inbox. All assets are local. The shipped review currently uses the Linen interface. [Design system](../../../DESIGN.md) · [Review behavior](../../product/review-ui.md)

From the repository root, serve this directory over loopback HTTP:

```sh
python3 -m http.server 8426 --bind 127.0.0.1 --directory docs/design/neutral-inbox
```

Open [the prototype](http://127.0.0.1:8426/). The artifact and its example bridge share this origin.

1. Close the Inbox to see the pins. Open a pin or use **Threads** to return to the Inbox.
2. Search for **Cut over**, open the thread, and try its target link. Use **Back to inbox** to return.
3. Open a thread and write a reply. Open **Thread actions** to resolve it, then use **Undo**.
4. Close the Inbox and exit the pin view. Turn on **Inspect**, then click, tap, or select text and choose **Comment**. On touch, try **Pick text** if the selection handles are hard to reach.
5. Change the artifact between Light and Dark from **Appearance**. Use the browser or OS preference to change Scena’s theme independently.

The prototype contains sample threads. Posting and resolving change the current page only. Draft text uses session storage. The sample bridge demonstrates target selection and pin placement. For production isolation, attachment recovery, and persistence, follow the [Scena architecture](../../architecture/readme.md).

[Implementation plan](implementation-plan.md)
