"""Reproduce the business evidence from original CSV and existing handover ZIP.
Usage: python analyze.py --data ford.csv --handover Ford_Market_Intelligence_Handover.zip
"""
import argparse, hashlib, json, zipfile, io
from pathlib import Path
import numpy as np
import pandas as pd
import statsmodels.api as sm
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error

KEY=['model','year','fuelType','transmission','engineSize']
BANDS=[0,10000,20000,40000,80000,np.inf]
LABELS=['0–9,999','10–19,999','20–39,999','40–79,999','80,000+']
MIN_N=30

def write(df, dest, name):
    df.to_csv(dest/name,index=False)

def stats(g):
    return g.price.agg(n='size',median='median',p25=lambda x:x.quantile(.25),p75=lambda x:x.quantile(.75))

def summarize(frame,keys):
    return frame.groupby(keys,observed=True,dropna=False).price.agg(n='size',median='median',p25=lambda x:x.quantile(.25),p75=lambda x:x.quantile(.75)).reset_index()

def score(y,p):
    return dict(n=len(y),mae=float(mean_absolute_error(y,p)),rmse=float(np.sqrt(mean_squared_error(y,p))),bias=float(np.mean(p-y)))

def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--data',required=True,type=Path); ap.add_argument('--handover',required=True,type=Path); ap.add_argument('--out',type=Path,default=Path(__file__).parent/'results'); args=ap.parse_args(); out=args.out; out.mkdir(parents=True,exist_ok=True)
    raw=pd.read_csv(args.data); dedup=raw.drop_duplicates(); clean=dedup.loc[dedup.year<=2026].copy(); clean.insert(0,'listing_id',range(1,len(clean)+1)); clean['model']=clean.model.str.strip(); clean=clean.reset_index(drop=True)
    clean['mileage_band']=pd.cut(clean.mileage,BANDS,right=False,labels=LABELS).astype(str)
    assert len(raw)==17966 and len(clean)==17811 and len(dedup)-len(clean)==1
    assert clean.isna().sum().sum()==0 and clean.price.gt(0).all() and clean.mileage.ge(0).all()
    train,test=train_test_split(clean,test_size=.2,random_state=42)
    with zipfile.ZipFile(args.handover) as z:
        path='ford_market_intelligence/artifacts/'
        ev=json.loads(z.read(path+'evaluation.json')); hold=pd.read_csv(io.BytesIO(z.read(path+'holdout_predictions.csv')))
    assert ev['data_sha256']==hashlib.sha256(args.data.read_bytes()).hexdigest()
    verify_cols=['model','year','transmission','mileage','fuelType','tax','mpg','engineSize','price']
    pd.testing.assert_frame_equal(test[verify_cols].reset_index(drop=True),hold.rename(columns={'actual_price':'price'})[verify_cols],check_dtype=False)
    test=test.reset_index(drop=True).assign(ml_prediction=hold.predicted_price,linear_prediction=hold.baseline_prediction)
    # Descriptive market snapshot, separate from the train-only comparator.
    for name,keys in [('model',['model']),('fuel',['fuelType']),('transmission',['transmission']),('year',['year']),('mileage',['mileage_band'])]:
        tab=clean.groupby(keys,observed=True).agg(n=('price','size'),median_price=('price','median'),mean_price=('price','mean'),p25=('price',lambda x:x.quantile(.25)),p75=('price',lambda x:x.quantile(.75)),median_mileage=('mileage','median'),median_mpg=('mpg','median')).reset_index(); tab['share']=tab.n/len(clean); write(tab,out,name+'_summary.csv')
    # Exact specification and mileage band. No cross-model or broader fallback for classification.
    cohort_keys=KEY+['mileage_band']; valid=train.loc[train.engineSize>0]; lookup=summarize(valid,cohort_keys); lookup['benchmark_eligible']=lookup.n>=MIN_N; write(lookup,out,'training_cohort_benchmarks.csv')
    evals=test.merge(lookup,on=cohort_keys,how='left',validate='many_to_one',sort=False); assert evals.listing_id.tolist()==test.listing_id.tolist()
    evals['eligible']=evals.n.ge(MIN_N)&evals.engineSize.gt(0)
    evals['benchmark_median']=evals['median'].where(evals.eligible); evals['benchmark_p25']=evals.p25.where(evals.eligible); evals['benchmark_p75']=evals.p75.where(evals.eligible)
    evals['gap_pct']=(evals.price/evals.benchmark_median-1)*100
    evals['classification']=np.select([~evals.eligible,evals.price<evals.benchmark_p25,evals.price>evals.benchmark_p75],['Insufficient comparables','Below cohort Q1','Above cohort Q3'],default='Within cohort IQR')
    evals['ml_abs_error']=(evals.price-evals.ml_prediction).abs(); evals['cohort_abs_error']=(evals.price-evals.benchmark_median).abs(); write(evals,out,'holdout_benchmark_evaluation.csv')
    covered=evals.loc[evals.eligible].copy(); assert len(covered)>0
    assert evals.loc[~evals.eligible,'benchmark_median'].isna().all()
    assert (covered.benchmark_p25<=covered.benchmark_median).all() and (covered.benchmark_median<=covered.benchmark_p75).all()
    # Match on exact spec and compare price medians between adjacent mileage bands.
    full=clean.loc[clean.engineSize>0]; c=summarize(full,cohort_keys); wide=c.pivot(index=KEY,columns='mileage_band',values=['n','median']); pairs=[]
    for a,b in [(LABELS[0],LABELS[1]),(LABELS[1],LABELS[2]),(LABELS[2],LABELS[3])]:
        w=wide.loc[wide['n'][a].ge(20)&wide['n'][b].ge(20)].copy()
        for k,row in w.iterrows():
            pairs.append(dict(zip(KEY,k))|dict(from_band=a,to_band=b,n_from=int(row[('n',a)]),n_to=int(row[('n',b)]),median_from=row[('median',a)],median_to=row[('median',b)],pct_difference=100*(row[('median',b)]/row[('median',a)]-1)))
    pair=pd.DataFrame(pairs); write(pair,out,'matched_mileage_cohorts.csv'); pair_summary=pair.groupby(['from_band','to_band']).pct_difference.agg(cohorts='size',median_pct='median',negative_share=lambda x:(x<0).mean(),p25=lambda x:x.quantile(.25),p75=lambda x:x.quantile(.75)).reset_index(); write(pair_summary,out,'matched_mileage_summary.csv')
    # Compare adjacent model years within model, fuel, transmission, engine, mileage band.
    k=['model','fuelType','transmission','engineSize','mileage_band']; a=summarize(full,k+['year']); b=a.copy(); b.year-=1; matched=a.merge(b,on=k+['year'],suffixes=('_older','_newer')); matched=matched.loc[matched.n_older.ge(20)&matched.n_newer.ge(20)].copy(); matched['pct_difference']=100*(matched.median_newer/matched.median_older-1); write(matched,out,'matched_year_cohorts.csv')
    # Descriptive within-spec log-price association; group demeaning + clustered SE.
    # Groups must contain >= 20 observations with mileage variation; all positive engine sizes only.
    reg=full.copy(); reg['log_price']=np.log(reg.price); reg['mileage_10k']=reg.mileage/10000; reg['group']=reg.groupby(KEY).ngroup(); groups=reg.groupby('group'); reg=reg.loc[groups.price.transform('size').ge(20)&groups.mileage.transform('nunique').gt(1)].copy(); g=reg.groupby('group'); y=reg.log_price-g.log_price.transform('mean'); x=reg[['mileage_10k']]-g[['mileage_10k']].transform('mean'); fit=sm.OLS(y,x).fit(cov_type='cluster',cov_kwds={'groups':reg.group}); coef=fit.params.iloc[0]; ci=fit.conf_int().iloc[0].to_numpy(); association=dict(n=len(reg),groups=reg.group.nunique(),pct_per_10k=100*np.expm1(coef),ci95_pct=[float(t) for t in 100*np.expm1(ci)],p=float(fit.pvalues.iloc[0]),within_r2=float(fit.rsquared))
    # Model risk by model, year, fuel, transmission and actual price band, using preexisting holdout predictions.
    evals['price_band']=pd.cut(evals.price,[0,5000,10000,15000,20000,30000,np.inf],right=False,labels=['<5K','5–10K','10–15K','15–20K','20–30K','30K+']).astype(str)
    risks=[]
    for dim in ['model','year','fuelType','transmission','price_band']:
        for segment,rows in evals.groupby(dim):
            r=score(rows.price,rows.ml_prediction); risks.append(dict(dimension=dim,segment=segment,**r,median_actual=float(rows.price.median()),mae_relative_to_median=r['mae']/rows.price.median(),p90_abs_error=float(rows.ml_abs_error.quantile(.9)),benchmark_coverage=float(rows.eligible.mean()),low_sample=len(rows)<30))
    risk=pd.DataFrame(risks); write(risk,out,'model_risk_by_segment.csv')
    overall=dict(raw=len(raw),clean=len(clean),duplicates=len(raw)-len(dedup),invalid_year=len(dedup)-len(clean),models=clean.model.nunique(),median_price=clean.price.median(),mean_price=clean.price.mean(),price_p25=clean.price.quantile(.25),price_p75=clean.price.quantile(.75),price_min=int(clean.price.min()),price_max=int(clean.price.max()),median_mpg=clean.mpg.median(),median_mileage=clean.mileage.median(),zero_engine=int(clean.engineSize.eq(0).sum()),model_year_min=int(clean.year.min()),model_year_max=int(clean.year.max()),top3_share=float(clean.model.value_counts().head(3).sum()/len(clean)),raw_mileage_correlation=clean.mileage.corr(clean.price),raw_year_correlation=clean.year.corr(clean.price))
    report=dict(source_sha256=ev['data_sha256'],overall=overall,benchmark=dict(min_n=MIN_N,train_n=len(train),test_n=len(test),eligible_cohorts=int(lookup.benchmark_eligible.sum()),all_cohorts=len(lookup),covered_n=len(covered),coverage=len(covered)/len(test),classification=evals.classification.value_counts().to_dict(),cohort=score(covered.price,covered.benchmark_median),ml_same_subset=score(covered.price,covered.ml_prediction),linear_same_subset=score(covered.price,covered.linear_prediction),ml_all=score(evals.price,evals.ml_prediction)),within_spec_mileage=association,matched_mileage=pair_summary.to_dict('records'),matched_year=dict(cohorts=len(matched),median_pct=float(matched.pct_difference.median()),positive_share=float(matched.pct_difference.gt(0).mean()),p25=float(matched.pct_difference.quantile(.25)),p75=float(matched.pct_difference.quantile(.75))),notes=['Historical asking prices, not transactions.','Same historical test split already used; no external validation.','Cohort thresholds selected as operational policy, not optimized.','Matched cohort medians are equal-weighted; cohorts may overlap across comparisons.','Within-spec association is descriptive, not causal; unmeasured condition and trim remain.'])
    (out/'summary.json').write_text(json.dumps(report,indent=2,default=lambda x:x.item(),allow_nan=False)+'\n'); print(json.dumps(report,indent=2,default=lambda x:x.item()))
if __name__=='__main__': main()
