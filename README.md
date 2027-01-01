# Old maps of where you are

Old government maps of any spot in the lower 48 states, lined up with today. Drag the bar to go through the years.

**This is a rough test page.** Nearly all of its maps and photos come straight from free public map servers. There are no accounts and no ads, and it doesn't record what you do. Your phone keeps a copy of the page and of maps you looked at lately, so it opens fast, even without a signal.

It has the most for ten states and Washington, DC: North Carolina, Virginia, Maryland, Pennsylvania, New York, South Carolina, Georgia, Florida, Texas and California. There the government maps come with old photos from the air, town and fire insurance maps, and history places.

- **Play** runs through the years by itself, anywhere on the map.
- **Layers** draws more on top of any year:
  - *Used to be water*: land that was open water, for New York, San Francisco, Washington, Baltimore, Philadelphia and Tampa Bay.
  - *Today's highways*: where they run on the older maps, plus nine freeways that came and went.
  - *Moving beach*: where the ocean shore was, survey by survey, and the lighthouses that moved or fell.
  - History places, what's gone, today's names, bare ground, and today's shore on lakes.
- **Send** makes a then-and-now picture, or a link that opens on the same spot and year with the same things drawn on top.
- **Places** has more than 200 spots worth a look, by state. Five lists cross the states: built on water, before the interstate, the moving beach, under the lakes, and colleges.
- **My places** opens the house you grew up in, your school or your first job on the map or photo closest to those years, and asks one question about it. It can print a page for the wall, then and now. What you save stays on your phone unless you send it.
- **Guess the year** hides the year of one old map or air photo a day, the same one for everyone. Drag the bar to guess, then see what gave it away. Your guesses stay on your phone too.

The page is hosted on GitHub Pages. GitHub, like most web hosts, logs the IP addresses of visitors ([what GitHub says about it](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection)). The maps and photos come from the public servers listed below, so those servers see which area you look at, and an address you type goes to the Census Bureau to be looked up.

## Where things come from

- **Old maps and place names:** US Geological Survey.
- **Street names, addresses and towns:** US Census Bureau. This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.
- **Photos:** USGS and USDA, NC OneMap, the North Carolina Department of Transportation, VGIN, Florida DEP, the University of South Florida, New York State ITS Geospatial Services, MD iMAP, the SC Revenue and Fiscal Affairs Office, the Georgia GIS Clearinghouse, Penn State University Libraries, PEMA and PASDA, TxGIO, and the DC Office of the Chief Technology Officer and the City of New York (both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), cropped and resized).
- **Old coast maps of Southern California, 1851 to 1889:** US Coast Survey, courtesy of the National Oceanic and Atmospheric Administration. Lined up by the San Francisco Estuary Institute and the Center for Geographic Studies at California State University, Northridge, and shared at [caltsheets.org](https://www.caltsheets.org/socal/). The page keeps its own copies of these 42 maps, trimmed to the edge of the paper.
- **Copies the page keeps itself**, because the servers of some counties and cities go down now and then: photos of Forsyth County and Winston-Salem (13 years from 1951 to 1994), Lee County (1938), Chatham County (1938), Kernersville (1994) and Cabarrus County (1938 and 1956, [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/), here too) in North Carolina, Naples (1940, 1953, 1962, 1973) and Hillsborough County (1938 to 1939, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) in Florida, Salinas (2002, 2007) and Oakland (2003) in California, old maps of Chatham County, NC (1870 to 1922), and fire insurance maps of Anderson, SC (1890 to 1918). They are cut into squares and made smaller. Some of them are in [a second repository](https://github.com/bahretc/old-maps-photos). Up close, the office's own sharper photo is used whenever its server answers.
- **More old maps and photos:** county, city, state, university and library servers, the New York Public Library's atlases (lined up by the library and its volunteers, drawn by Allmaps), OldInsuranceMaps.net and others. Each one is credited next to its year and on [the sources page](https://bahretc.github.io/old-maps/sources.html), with its terms. Some allow free, non-commercial use only.
- **History places** (the History switch: the same ten states and Washington, DC, plus battlefields and national historic trails everywhere): state marker programs and preservation offices, the National Register of Historic Places, the Library of Congress, USGS, NOAA, and many counties, cities and libraries, all named on the sources page. Virginia's roadside signs are read live from the state's own server each time.
- **What's gone:** the places in those same lists that are gone, or that the government's list of names calls "historical", plus old post offices (Cameron Blevins and Richard W. Helbock's data on US post offices).
- **Bare ground:** US Geological Survey, 3D Elevation Program. The page reads the elevation files itself and draws the shading in your browser.
- **When was this built?:** county, city and state property records in New York, Florida, Maryland, Los Angeles, San Francisco, DC, Philadelphia, Houston, San Antonio, Fort Worth, Atlanta, Savannah and Charleston, 47 North Carolina counties, and parts of Virginia, Texas, Pennsylvania, Georgia and South Carolina. The page asks for the year of one spot, only when you press the button, and never for owners or prices.
- **Colleges and historic districts in the search:** the US Department of Education's list of colleges, the National Register of Historic Places and New York City's landmarks office.
- **Today's shore on old maps:** lake outlines from the US Geological Survey's National Hydrography Dataset. The year each dam was finished comes from the National Inventory of Dams, US Army Corps of Engineers. Not for navigation.
- **Used to be water:** the National Oceanic and Atmospheric Administration (NOAA), for today's shore and the old shore surveys, plus shores traced from old city maps named on the sources page. Not for navigation.
- **Today's highways:** US Census Bureau roads, with lanes, traffic and bridge years from the Federal Highway Administration.
- **Moving beach:** the US Geological Survey's National Assessment of Shoreline Change and NOAA. Lighthouse years come mostly from the Lighthouse Directory at the University of North Carolina, the National Park Service and the United States Lighthouse Society. Not for navigation.
- **Map viewer:** Leaflet, see `lib/LICENSE.txt`. **Lettering:** Overpass, see `font/LICENSE.txt`.

## How the page is put together

There is no server and nothing to install: everything here is plain files.

- `page.html` is the page the way it was written, with every script on its own. Start there if you want to read the code.
- `index.html` is the same page packed for phones. It shows a ready-made picture of the first spot right away, then loads `fast/core-….js` (what the first map needs) and after that `fast/later-….js` (everything else). The files in `fast` are made from the scripts next to it.
- `sw.js` keeps the page on the phone. When a new version is up, the page says so and offers to reload.
- `oldmaps.js` reads the government's map files a small piece at a time, in the background, so the map stays smooth while it works.
- About, then “Speed on this phone”, shows how fast the page is for you and whether it ever crashed. Those numbers stay on your phone.

## Accessibility

Built and checked against WCAG 2.1 AA: it works with a keyboard alone, with large text, in dark mode and with high-contrast settings, and nothing depends on color alone. There is a "Black and white, stronger lines" switch for old maps that are hard to read. It has been checked with automated tools and by hand in a browser, but not yet with real screen readers. If something doesn't work for you, please open an issue.

Old maps can be off by a few hundred feet, so don't use them to find a property line.
