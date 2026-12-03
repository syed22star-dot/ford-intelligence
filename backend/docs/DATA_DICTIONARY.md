# Data dictionary and provenance

Source: user-provided `ford(1).csv`, byte-for-byte copy stored as data/raw/ford.csv. Source URL/license/currency/unit metadata not present in CSV; confirm before public redistribution or currency conversion. SHA-256 in artifacts/quality.json. The model validation is based on the uploaded corrected validation notebook. Source covers manufacturing model years 1996–2020 after cleaning; collection date is unknown.

| Column | Meaning | Type/notes |
|---|---|---|
| model | Ford model label | Text, trim for display only; 23 normalized categories |
| year | Manufacturing/model year | Integer; not listing/sale date |
| price | Listed asking price | Positive integer, target, currency unverified |
| transmission | Transmission type | Manual, Automatic, Semi-Auto |
| mileage | Vehicle distance reading | Nonnegative integer; distance unit unverified |
| fuelType | Fuel category | Petrol, Diesel, Hybrid, Electric, Other |
| tax | Recorded tax amount | Integer; currency/period unverified |
| mpg | Recorded fuel efficiency | Numeric; gallon convention not verified |
| engineSize | Engine size | Numeric; likely litres, verify; 51 zero values retained |
| listing_id | Generated surrogate | Sequential identifier for cleaned row; not original VIN or unique vehicle ID |

No location, time of listing, sale status, purchase price, costs, dealer ID, stock duration, transaction date, profit or customer identifiers. No reliable unique physical vehicle ID. This project cannot measure actual revenue, margin, turnover, conversion, market share, vehicle depreciation through time or present-day prices. It can describe the supplied historical listing sample and estimate asking price conditional on recorded features. Report age only as model-year comparison; if using a reference year 2020 (latest observed), label it as reference-year age proxy, not true age at listing.
