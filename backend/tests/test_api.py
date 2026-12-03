from pathlib import Path
import io
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from ford.api import app
from ford.data import DEMO_LISTINGS, PROCESSED, RAW, load_and_clean
@pytest.fixture(scope='module')
def client():
    with TestClient(app) as c: yield c

def test_cleaning():
    if PROCESSED.exists():
        processed = pd.read_csv(PROCESSED)
        assert len(processed) == 17811
    else:
        demo_df = pd.read_csv(DEMO_LISTINGS)
        assert len(demo_df) == 1800
        assert demo_df["listing_id"].min() >= 900001
    if RAW.exists():
        d, q = load_and_clean()
        assert len(d) == 17811 and q['exact_duplicates_removed'] == 154 and q['invalid_year_rows_removed'] == 1
    else:
        sample = Path(__file__).resolve().parent / "_tmp_synthetic_clean_check.csv"
        try:
            sample.write_text(
                "model,year,price,transmission,mileage,fuelType,tax,mpg,engineSize\n"
                "Fiesta,2018,10000,Manual,15000,Petrol,145,55.4,1.0\n"
                "Fiesta,2018,10000,Manual,15000,Petrol,145,55.4,1.0\n"
                "Focus,2060,12000,Manual,10000,Petrol,145,50.0,1.0\n",
                encoding="utf-8",
            )
            d, q = load_and_clean(sample)
            assert len(d) == 1 and q['exact_duplicates_removed'] == 1 and q['invalid_year_rows_removed'] == 1
        finally:
            sample.unlink(missing_ok=True)

def test_health(client):
    h = client.get('/health').json()
    assert h['rows'] == (17811 if PROCESSED.exists() else 1800)

def test_metrics(client):
    e=client.get('/api/v1/evaluation').json(); assert e['selected_model']=='hist_gradient_boosting'; assert e['holdout']['linear_onehot']['r2']==pytest.approx(.8576924949170016); assert e['holdout'][e['selected_model']]['r2']==pytest.approx(.9429519526167273)

def test_summary(client):
    expected_rows = 17811 if PROCESSED.exists() else 1800
    j=client.post('/api/v1/analytics',json={}).json()
    assert j['summary']['listings']==expected_rows
    if PROCESSED.exists():
        assert j['summary']['median_price']==11289
    assert sum(x['listings'] for x in j['by_model'])==expected_rows
    assert sum(x['count'] for x in j['price_histogram'])==expected_rows

def test_filters_and_csv(client):
    f={'models':['Fiesta'],'year_min':2017,'year_max':2018}; a=client.post('/api/v1/analytics',json=f).json(); r=client.post('/api/v1/export.csv',json=f); d=pd.read_csv(io.StringIO(r.text)); assert len(d)==a['summary']['listings']; assert set(d.model)=={'Fiesta'}; assert d.year.between(2017,2018).all(); assert client.post('/api/v1/listings',json={'filters':f,'page_size':3}).json()['total']==len(d)

def test_empty(client):
    a=client.post('/api/v1/analytics',json={'year_min':2100}).json(); assert a['summary']['listings']==0 and a['summary']['median_price'] is None and a['by_model']==[]

def test_invalid_filters(client):
    assert client.post('/api/v1/analytics',json={'price_min':100,'price_max':10}).status_code==422; assert client.post('/api/v1/analytics',json={'models':['Unknown']}).status_code==422

def test_predict(client):
    x={'model':'Fiesta','year':2018,'transmission':'Manual','mileage':20000,'fuelType':'Petrol','tax':145,'mpg':55.4,'engineSize':1.0}; r=client.post('/api/v1/predict',json=x); assert r.status_code==200,r.text; j=r.json(); assert j['heuristic_band']['lower']<=j['predicted_price']<=j['heuristic_band']['upper']; assert j['peer_segment']['listings']>0
    assert client.post('/api/v1/predict',json={**x,'year':2060}).status_code==422; assert client.post('/api/v1/predict',json={**x,'model':'Unknown'}).status_code==422; assert client.post('/api/v1/predict',json={**x,'mileage':-1}).status_code==422

def test_evaluation_residuals(client):
    res = client.get('/api/v1/evaluation/residuals')
    assert 'no-store' in res.headers.get('cache-control', '')
    assert len(res.json()['rows']) == (3563 if PROCESSED.exists() else 369)

def test_http_cache_control_headers(client):
    h = client.get('/health')
    assert h.status_code == 200
    assert 'no-store' in h.headers.get('cache-control', '')
    m = client.get('/api/v1/metadata')
    assert m.status_code == 200
    assert 'max-age=300' in m.headers.get('cache-control', '')
    hb = client.get('/api/v1/benchmark/holdout?page=1&page_size=5')
    assert hb.status_code == 200
    assert 'no-store' in hb.headers.get('cache-control', '')
    ls = client.post('/api/v1/listings', json={'page': 1, 'page_size': 5})
    assert ls.status_code == 200
    assert 'no-store' in ls.headers.get('cache-control', '')

def test_report(client): assert 'Ford listing intelligence' in client.post('/api/v1/report.md',json={}).text

def test_pagination(client):
    q={'sort_by':'price','descending':True,'page_size':10}; a=client.post('/api/v1/listings',json=q).json(); b=client.post('/api/v1/listings',json={**q,'page':2}).json(); assert a['rows'][0]['price']>=a['rows'][-1]['price']>=b['rows'][0]['price']; assert not {r['listing_id'] for r in a['rows']} & {r['listing_id'] for r in b['rows']}

def test_public_csv_export_gate(client, monkeypatch):
    monkeypatch.setenv('ENABLE_PUBLIC_RAW_EXPORT', 'false')
    blocked = client.post('/api/v1/export.csv', json={'models': ['Fiesta']})
    assert blocked.status_code == 403
    assert 'redistribution' in blocked.json()['detail'].lower()

    pass
