# The Gilbreath Principle

[Open the interactive visualization](https://gilbreath.dfsdevops.com/)

To use it offline, open `index.html` in your browser. No build step or server is required.

## Try a shuffle

1. Choose **Original** for red and black pairs or **Generalized** for repeating patterns of three to six types.
2. Set the deck size and cut position. Leave **Reverse packet A** checked and the group offset at zero for a Gilbreath shuffle.
3. Choose an interleaving style and click **Shuffle again**. To deal manually, rewind and use **Drop A** or **Drop B**. The slider lets you revisit any step.

Read the three columns from top to bottom. Arrows connect the cards in packets A and B to their positions in the combined sequence. Numbers on the cards show their original positions. Select a group to trace its cards, or choose **Sequence** to hide the boxes.

A red × marks a remaining card whose type already appears in the current group. Only the top remaining card of each packet can be drawn next. Try turning off the reversal or shifting the group offset to see when repeats become possible.

## Tests

Run the mathematical checks with Node.js from the repository root.

```sh
node tests/gilbreath.test.cjs
```

The browser checks require Google Chrome and the Playwright package. They open the local HTML file and save screenshots in the system temporary directory.

```sh
npm install --no-save --no-package-lock playwright
node tests/gilbreath.browser.cjs
```

Set `GILBREATH_URL` to test a hosted copy or `GILBREATH_SCREENSHOTS` to choose a screenshot directory.

## Further reading

- [Gilbreath shuffle on Wikipedia](https://en.wikipedia.org/wiki/Gilbreath_shuffle)
- [Martin Gardner on the original principle](https://www.scientificamerican.com/blog/observations/a-quarter-century-of-recreational-m-2010-05-26/)
- [Ramprasad Saptharishi on the generalized principle, slides 54–64](https://www.tcs.tifr.res.in/~ramprasad/assets/slides/2025-07-07-gilbreath.pdf#page=54)
