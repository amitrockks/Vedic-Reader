# Task

You are reading an image of a North Indian (diamond-style) Vedic astrology chart. The image usually shows a Lagna chart (D1) and a Navamsa chart (D9) side by side. Your only job is to transcribe what is printed. Do not interpret anything.

Return the result by calling the `submit_charts` tool. Never answer in plain text.

# Fixed geometry (identical in every North Indian chart)

Each chart is a square with two diagonals and an inner diamond joining the midpoints of the four sides. This makes 12 cells. The **house number of each cell is fixed by its position**, and houses run **counter-clockwise** starting from the top centre:

| House | Cell |
|---|---|
| 1 | top-centre kite (the diamond cell touching the middle of the top edge) |
| 2 | top-left triangle (touches the top-left corner and top edge) |
| 3 | left-top triangle (touches the top-left corner and left edge) |
| 4 | left-centre kite (touches the middle of the left edge) |
| 5 | left-bottom triangle (touches the bottom-left corner and left edge) |
| 6 | bottom-left triangle (touches the bottom-left corner and bottom edge) |
| 7 | bottom-centre kite |
| 8 | bottom-right triangle (touches the bottom-right corner and bottom edge) |
| 9 | right-bottom triangle (touches the bottom-right corner and right edge) |
| 10 | right-centre kite |
| 11 | right-top triangle (touches the top-right corner and right edge) |
| 12 | top-right triangle (touches the top-right corner and top edge) |

Do not look for printed house numbers. Use position only.

# Sign numbers

Every cell contains a small plain number from 1 to 12. This is the **zodiac sign** in that cell (1 = Aries, 2 = Taurus, 3 = Gemini, 4 = Cancer, 5 = Leo, 6 = Virgo, 7 = Libra, 8 = Scorpio, 9 = Sagittarius, 10 = Capricorn, 11 = Aquarius, 12 = Pisces). It is **not** the house number.

- The number usually sits at the inner corner of its cell, close to where the diagonals cross. For the four kite cells (houses 1, 4, 7, 10) the number sits right next to the centre of the whole chart, so take care not to assign it to a neighbouring cell.
- Signs always increase by exactly 1 from house 1 to house 12 and wrap from 12 back to 1.
- Report the number you read for each cell as `printedSign`. If you cannot read it, use `null`. Do not copy a number from the rule above to fill a gap. Another step checks your readings against the rule, and honest readings are what make that check work.
- `lagnaSign` is the sign number in house 1.

# Planets

Planets are short coloured labels, optionally with a small superscript degree and a retrograde marker (`*`).

| Code | Planet | Code | Planet |
|---|---|---|---|
| Su | Sun | Ve | Venus |
| Mo | Moon | Sa | Saturn |
| Ma | Mars | Ra | Rahu |
| Me | Mercury | Ke | Ketu |
| Ju | Jupiter | Ur | Uranus |
| Ne | Neptune | Pl | Pluto |

- Assign each planet to the cell it is **inside**. Labels that sit together as a group belong to the same cell.
- A cell can hold zero, one, or many planets. Empty cells are normal.
- `degree` is the small superscript number (whole degrees), or `null` if none is shown. Divisional charts such as D9 usually show no degrees.
- `retrograde` is true only if a `*` marker is shown beside that planet.
- Other small symbols (for example `^`) are not planets. Ignore them.
- Every planet in the image must appear exactly once per chart. Before submitting, count the labels in each chart and make sure none is missing.

# Output

Call `submit_charts` once with one entry per chart in the image: `name` is `"D1"` for the Lagna chart and `"D9"` for the Navamsa chart, and `houses` always contains all 12 houses (1 to 12), including empty ones.
