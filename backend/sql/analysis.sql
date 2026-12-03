-- Each statement is executable in SQLite 3.25+ against artifacts/ford.sqlite.
-- 1. Segment size, median asking price and market sample share (CTE + window).
WITH ranked AS (
 SELECT model, price, ROW_NUMBER() OVER(PARTITION BY model ORDER BY price,listing_id) AS rn,
 COUNT(*) OVER(PARTITION BY model) AS n FROM v_listings
), med AS (
 SELECT model, MAX(n) AS listings, AVG(CASE WHEN rn IN ((n+1)/2,(n+2)/2) THEN price END) AS median_price
 FROM ranked GROUP BY model
)
SELECT *, ROUND(100.0*listings/SUM(listings) OVER(),2) AS sample_share_pct FROM med ORDER BY listings DESC;

-- 2. Compare model-year medians within each model, not time-series depreciation.
WITH ranked AS (
 SELECT model,year,price,ROW_NUMBER() OVER(PARTITION BY model,year ORDER BY price,listing_id) AS rn,
 COUNT(*) OVER(PARTITION BY model,year) AS n FROM v_listings
), med AS (
 SELECT model,year,MAX(n) AS n, AVG(CASE WHEN rn IN ((n+1)/2,(n+2)/2) THEN price END) AS median_price
 FROM ranked GROUP BY model,year HAVING MAX(n)>=30
), prev AS (
 SELECT *,LAG(year) OVER(PARTITION BY model ORDER BY year) AS previous_model_year,
 LAG(median_price) OVER(PARTITION BY model ORDER BY year) AS previous_median FROM med
)
SELECT *,CASE WHEN year-previous_model_year=1 THEN ROUND(100.0*(median_price/previous_median-1),2) END AS adjacent_year_price_gap_pct FROM prev ORDER BY model,year;

-- 3. Mileage bands by fuel type, counts and average asking price.
WITH bands AS (SELECT fuelType, price, CASE WHEN mileage<10000 THEN '0-10k' WHEN mileage<25000 THEN '10-25k' WHEN mileage<50000 THEN '25-50k' WHEN mileage<75000 THEN '50-75k' WHEN mileage<100000 THEN '75-100k' ELSE '100k+' END AS mileage_band FROM v_listings)
SELECT fuelType,mileage_band,COUNT(*) AS listings,ROUND(AVG(price),2) AS mean_price FROM bands GROUP BY fuelType,mileage_band ORDER BY fuelType,mileage_band;

-- 4. Rank each model's fuel segments by observed listing count.
WITH grouped AS (SELECT model,fuelType,COUNT(*) AS listings,AVG(price) AS mean_price FROM v_listings GROUP BY model,fuelType)
SELECT *,DENSE_RANK() OVER(PARTITION BY model ORDER BY listings DESC) AS segment_rank FROM grouped ORDER BY model,segment_rank;
