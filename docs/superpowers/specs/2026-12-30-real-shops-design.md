# Real shops on Damrak and Dam square

Date: 2026-12-30. Status: approved by the owner in chat.

## Intent

People who know Amsterdam must recognise Damrak and Dam square. The businesses there get their real names, logos and colours, at their real addresses. This reverses the earlier choice to keep shop names out of the ride.

## Design

- **Data.** OpenStreetMap gives the businesses with an address on Damrak or Dam. On 2026-12-30 there were 69. Wikidata and Wikimedia Commons give the logos of the brands, where a logo exists.
- **Place.** Each business goes to the front nearest to its real address, in the correct order along the street.
- **Brands with a logo.** The logo and the brand colours are on the main sign, the side sign and the awning.
- **Other businesses.** The real name in a letter style and colours that match the type of business. The goods in the window match the type too.
- **Hotels and museums.** A shop front with posters, so the Damrak has no doors of houses there. (Changed on 2026-12-30.)
- **Full Damrak.** Primark and TK Maxx have more fronts, and common shops with plain words such as "Souvenirs" fill the others. Only two houses stay.
- **Corners.** Swarovski is on the corner of the Dam and the Nieuwendijk, and Dior on the corner of the Dam and the Damrak. Dior is not in OpenStreetMap, so `bake-shops.mjs` adds it.
- **Large buildings.** De Bijenkorf and the other modelled buildings get signs. Their shapes do not change.
- **No change.** The four project shops, and the invented names in all other streets.
- **Files.** The script saves the data and the logos in the project. The ride makes no live requests. Closed businesses stay until the script runs again.
- **Credits.** The credits name the sources and say that there is no connection with the brands.

## Non-goals

- No photos of the real fronts. The shops are recognisable, but not exact.
- No real names in other streets.

## Approaches

- **A. Real name in a matching letter style when open data has no logo.** Quick, and easy to update. The sign is not an exact copy. The owner picked this one.
- **B. Logos from the websites of the businesses.** Closer to reality, but collected by hand, and the permission to use them is less clear.

## Left to the builder

File formats, the size of the logo texture, the letter styles, and the way to handle a business that has no free front near its address.
