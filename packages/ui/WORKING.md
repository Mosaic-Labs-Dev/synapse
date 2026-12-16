# Working beside an answer

Use **Sketch** to draw with a mouse, pen or touch. **Clear sketch** erases the strokes. Use **Paper photo** to take or choose a picture. The camera option depends on your device and may open a file picker instead. Choose an image your browser can display. SVG files are excluded.

Select the preview to enlarge it. Select it again to return to the smaller view. **Replace photo** keeps the old preview until the new one opens, so cancelling or choosing an unreadable file leaves your work intact. **Remove photo** also cancels a pending replacement. Tab reaches each control, and Enter or Space activates it. Drawing itself needs a pointer.

Type or dictate your answer. Only the text is submitted. You can compare the sketch and photo with the feedback. Any mark applies to the submitted text alone. Time spent working on an open marked question counts as before.

The app keeps strokes and photos on this page for the current question, including through a failed request and retry. They disappear on a new question, reload or leaving the page. The camera or photo library on your device may keep its own copy.

## Browser check

Run `npm run demo` from the repository root and visit [/check](http://127.0.0.1:3000/check). The [synthetic course](../web/test/course-browser.mjs) exercises drawing, replacing and removing a local image, a failed request, comparison and a fresh activity. To check a device, try its pen, camera and file picker on the same server at [/](http://127.0.0.1:3000/). Use a synthetic image. In the network panel check that working creates no upload and that only your text appears as the answer. Try a narrow window and both colour schemes.
