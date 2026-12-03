"""Reproduce supplied validation and select challenger by training-only CV."""
import json,platform
import numpy as np
import pandas as pd
import sklearn,joblib
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import StandardScaler,OneHotEncoder,OrdinalEncoder
from sklearn.pipeline import Pipeline
from sklearn.model_selection import train_test_split,KFold,cross_validate,cross_val_predict
from sklearn.linear_model import LinearRegression,Ridge
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import r2_score,mean_absolute_error,mean_squared_error,median_absolute_error
from sklearn.inspection import permutation_importance
from threadpoolctl import threadpool_limits
from ford.data import *
ART=ROOT/'artifacts'
def write_json(path,obj): path.write_text(json.dumps(obj,indent=2,allow_nan=False)+'\n')
def pipeline(model,ordinal=False):
    enc=OrdinalEncoder(handle_unknown='use_encoded_value',unknown_value=-1) if ordinal else OneHotEncoder(drop='first',handle_unknown='ignore',sparse_output=False)
    return Pipeline([('preprocess',ColumnTransformer([('numeric',StandardScaler(),NUM),('categorical',enc,CAT)])),('model',model)])
def score(y,p):
    return {'r2':float(r2_score(y,p)),'mae':float(mean_absolute_error(y,p)),'rmse':float(np.sqrt(mean_squared_error(y,p))),'median_ae':float(median_absolute_error(y,p)),'bias_pred_minus_actual':float(np.mean(p-y))}
def main():
    ART.mkdir(exist_ok=True); PROCESSED.parent.mkdir(exist_ok=True,parents=True)
    clean,quality=load_and_clean(); display_frame(clean).to_csv(PROCESSED,index=False); write_json(ART/'quality.json',quality)
    X=clean[FEATURES]; y=clean.price; Xtr,Xte,ytr,yte=train_test_split(X,y,test_size=.2,random_state=SEED)
    cv=KFold(n_splits=5,shuffle=True,random_state=SEED)
    models={'linear_onehot':pipeline(LinearRegression()),'linear_ordinal':pipeline(LinearRegression(),True),'ridge_onehot':pipeline(Ridge(alpha=1.0)),'hist_gradient_boosting':pipeline(HistGradientBoostingRegressor(max_iter=250,learning_rate=.08,max_leaf_nodes=31,min_samples_leaf=20,l2_regularization=1,random_state=SEED))}
    results=[]; folds=[]
    with threadpool_limits(limits=1):
        for name,model in models.items():
            s=cross_validate(model,Xtr,ytr,cv=cv,scoring={'r2':'r2','mae':'neg_mean_absolute_error','rmse':'neg_root_mean_squared_error'},error_score='raise')
            row={'model':name,'cv_r2':float(s['test_r2'].mean()),'cv_r2_sd':float(s['test_r2'].std()),'cv_mae':float(-s['test_mae'].mean()),'cv_rmse':float(-s['test_rmse'].mean())}; results.append(row); print(row,flush=True)
            for i in range(5): folds.append({'model':name,'fold':i+1,'r2':float(s['test_r2'][i]),'mae':float(-s['test_mae'][i]),'rmse':float(-s['test_rmse'][i])})
        winner=max(results,key=lambda r:r['cv_r2'])['model']; held={}; preds={}
        for name in dict.fromkeys(['linear_onehot','linear_ordinal',winner]):
            m=models[name]; m.fit(Xtr,ytr); p=m.predict(Xte); held[name]=score(yte,p); preds[name]=p
            if name.startswith('linear_'):
                n=len(yte); k=m.named_steps['preprocess'].transform(Xte).shape[1]; held[name].update({'encoded_features':k,'adjusted_r2':float(1-(1-held[name]['r2'])*(n-1)/(n-k-1))})
        selected=models[winner]; p=preds[winner]; oof=cross_val_predict(selected,Xtr,ytr,cv=cv); q=float(np.quantile(np.abs(ytr.to_numpy()-oof),.9,method='higher'))
        imp=permutation_importance(selected,Xte,yte,n_repeats=5,random_state=SEED,scoring='r2',n_jobs=1)
    importance=sorted([{'feature':f,'mean_r2_drop':float(m),'sd':float(s)} for f,m,s in zip(FEATURES,imp.importances_mean,imp.importances_std)],key=lambda v:v['mean_r2_drop'],reverse=True)
    residual=Xte.copy(); residual['model']=residual.model.str.strip(); residual['actual_price']=yte; residual['predicted_price']=p; residual['residual_actual_minus_predicted']=yte-p; residual['absolute_error']=abs(yte-p); residual['baseline_prediction']=preds['linear_onehot']; residual.to_csv(ART/'holdout_predictions.csv',index=False)
    segments=[]
    for col in ['model','fuelType','transmission','year']:
        for val,g in residual.groupby(col): segments.append({'dimension':col,'segment':str(val),'n':len(g),'mae':float(g.absolute_error.mean()),'bias_pred_minus_actual':float(-g.residual_actual_minus_predicted.mean()),'rmse':float(np.sqrt(np.mean(g.residual_actual_minus_predicted**2)))})
    pd.DataFrame(segments).to_csv(ART/'holdout_segments.csv',index=False); pd.DataFrame(folds).to_csv(ART/'cv_folds.csv',index=False); pd.DataFrame(results).to_csv(ART/'model_comparison.csv',index=False)
    mapping={}
    for label in Xtr.model.value_counts().index: mapping.setdefault(label.strip(),label)
    meta={'selected_model':winner,'train_rows':len(Xtr),'test_rows':len(Xte),'seed':SEED,'cv_folds':5,'selection_metric':'mean training-only CV R2','cv_results':results,'holdout':held,'permutation_importance':importance,'approximate_error_band':{'method':'90th percentile absolute training out-of-fold error; heuristic, not calibrated prediction interval','half_width':q,'observed_holdout_coverage':float(np.mean(np.abs(yte.to_numpy()-p)<=q))},'training_ranges':{c:{'min':float(Xtr[c].min()),'max':float(Xtr[c].max())} for c in NUM},'model_mapping':mapping,'training_categories':{c:sorted(Xtr[c].unique().tolist()) for c in CAT if c!='model'},'versions':{'python':platform.python_version(),'scikit_learn':sklearn.__version__,'pandas':pd.__version__,'numpy':np.__version__},'data_sha256':quality['source_sha256']}
    write_json(ART/'evaluation.json',meta); joblib.dump(selected,ART/'model.joblib',compress=3); print('Selected:',winner,held,flush=True)
if __name__=='__main__': main()
