// Create text parameter FordCsvPath with the full path to data/raw/ford.csv.
// New blank query named Listings; paste this entire expression in Advanced Editor.
let
    Source = Csv.Document(File.Contents(FordCsvPath),[Delimiter=",", Columns=9, Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Types = Table.TransformColumnTypes(Headers,{{"model", type text},{"year", Int64.Type},{"price", Int64.Type},{"transmission",type text},{"mileage",Int64.Type},{"fuelType",type text},{"tax",Int64.Type},{"mpg",type number},{"engineSize",type number}},"en-GB"),
    // Buffer preserves a stable row order for duplicate removal and surrogate IDs.
    Dedup = Table.Distinct(Table.Buffer(Types)),
    ValidYear = Table.SelectRows(Dedup, each [year] <= 2026),
    DisplayLabels = Table.TransformColumns(ValidYear,{{"model",Text.Trim,type text}}),
    ListingID = Table.AddIndexColumn(DisplayLabels,"listing_id",1,1,Int64.Type),
    MileageBand = Table.AddColumn(ListingID,"Mileage Band",each if [mileage]<10000 then "0–10k" else if [mileage]<25000 then "10–25k" else if [mileage]<50000 then "25–50k" else if [mileage]<75000 then "50–75k" else if [mileage]<100000 then "75–100k" else "100k+",type text),
    MileageSort = Table.AddColumn(MileageBand,"Mileage Band Sort", each if [mileage]<10000 then 1 else if [mileage]<25000 then 2 else if [mileage]<50000 then 3 else if [mileage]<75000 then 4 else if [mileage]<100000 then 5 else 6,Int64.Type),
    AgeProxy = Table.AddColumn(MileageSort,"Age at 2020 Reference",each 2020-[year],Int64.Type),
    ZeroEngine = Table.AddColumn(AgeProxy,"Zero Engine Flag",each if [engineSize]=0 then 1 else 0,Int64.Type)
in ZeroEngine
