# places.txt.gz

Towns, regions and countries for the "Town or area" suggestions, biggest places first.
Made from [GeoNames](https://www.geonames.org) (`cities500`, `admin1CodesASCII`, `countryInfo`), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Shortened and sorted by us.

To refresh it, download and unzip those three files into a folder, then run:

    python3 scripts/make_places.py <folder> data/places.txt.gz
