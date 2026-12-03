"""Build a portable SQLite analytical store from the exact cleaned listings."""
import sqlite3
import pandas as pd
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def main():
    db=ROOT/'artifacts/ford.sqlite'; db.unlink(missing_ok=True)
    d=pd.read_csv(ROOT/'data/processed/listings.csv')
    with sqlite3.connect(db) as c:
        c.execute('PRAGMA foreign_keys=ON')
        for column,table,key in [('model','dim_model','model_id'),('fuelType','dim_fuel','fuel_id'),('transmission','dim_transmission','transmission_id')]:
            dim=pd.DataFrame({column:sorted(d[column].unique())}); dim.insert(0,key,range(1,len(dim)+1)); c.execute(f'CREATE TABLE {table} ({key} INTEGER PRIMARY KEY, {column} TEXT UNIQUE NOT NULL)'); c.executemany(f'INSERT INTO {table} VALUES (?,?)',dim.itertuples(index=False,name=None)); d=d.merge(dim,on=column,validate='many_to_one')
        c.execute('''CREATE TABLE fact_listing (listing_id INTEGER PRIMARY KEY, model_id INTEGER NOT NULL REFERENCES dim_model(model_id), fuel_id INTEGER NOT NULL REFERENCES dim_fuel(fuel_id), transmission_id INTEGER NOT NULL REFERENCES dim_transmission(transmission_id), year INTEGER NOT NULL, price INTEGER NOT NULL CHECK(price>0), mileage INTEGER NOT NULL CHECK(mileage>=0), tax INTEGER NOT NULL, mpg REAL NOT NULL, engineSize REAL NOT NULL)''')
        cols=['listing_id','model_id','fuel_id','transmission_id','year','price','mileage','tax','mpg','engineSize']; c.executemany('INSERT INTO fact_listing VALUES (?,?,?,?,?,?,?,?,?,?)',d[cols].itertuples(index=False,name=None)); c.execute('CREATE INDEX ix_segment ON fact_listing(model_id,year,fuel_id,transmission_id)'); c.execute('CREATE INDEX ix_price ON fact_listing(price)')
        c.execute('''CREATE VIEW v_listings AS SELECT f.listing_id,m.model,f.year,f.price,t.transmission,f.mileage,u.fuelType,f.tax,f.mpg,f.engineSize FROM fact_listing f JOIN dim_model m USING(model_id) JOIN dim_fuel u USING(fuel_id) JOIN dim_transmission t USING(transmission_id)''')
        assert c.execute('SELECT COUNT(*) FROM v_listings').fetchone()[0]==len(d)
        assert not c.execute('PRAGMA foreign_key_check').fetchall()
    print('SQLite store built and integrity checks passed:',db)
if __name__=='__main__': main()
