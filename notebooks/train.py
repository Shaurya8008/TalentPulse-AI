import pandas as pd, numpy as np, matplotlib.pyplot as plt, seaborn as sns, re, joblib
from pathlib import Path
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split, GridSearchCV, cross_val_score, cross_val_predict, StratifiedKFold, learning_curve
from sklearn.linear_model import LogisticRegression, LinearRegression
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor, VotingClassifier
from sklearn.neighbors import KNeighborsClassifier, KNeighborsRegressor
from sklearn.naive_bayes import GaussianNB
from sklearn.metrics import *
from sklearn.inspection import permutation_importance, PartialDependenceDisplay
from IPython.display import display
SEED=42
np.random.seed(SEED)
sns.set_theme(style='whitegrid')
OUT=Path('stage2'); OUT.mkdir(exist_ok=True)

df=pd.read_csv('hr_attrition_performance.csv'); print(df.shape)

df.columns=df.columns.str.strip().str.lower().str.replace(r'\W+', '_', regex=True)

df=df.drop_duplicates().reset_index(drop=True); print(df.shape)

print(df.employee_id.is_unique); assert df.employee_id.is_unique, 'Investigate repeated employee IDs before splitting'

def clean_income(x):
    if pd.isna(x): return np.nan
    return pd.to_numeric(re.sub(r'[^0-9.\-]','',str(x)),errors='coerce')
# Currency symbols treated as formatting corruption, not exchange rates.
df['monthly_income_clean']=df.monthly_income.map(clean_income)

df=df.drop(columns='monthly_income').rename(columns={'monthly_income_clean':'monthly_income'})

def standardize(x): return x.strip().title() if isinstance(x,str) else x
for c in ['department','overtime']: df[c]=df[c].map(standardize)
df.department=df.department.replace({'Hr':'HR','It':'IT','R&D':'R&D'})

df.business_travel=df.business_travel.replace({'Travel_Rarly':'Travel_Rarely','NonTravel':'Non-Travel'})

# Exploratory copy only; model inputs retain missing values for fold-local imputation.
model_raw=df.copy(); nums=df.select_dtypes('number').columns; cats=df.select_dtypes('object').columns.difference(['employee_id','date_of_joining','attrition']); df[nums]=SimpleImputer(strategy='median').fit_transform(df[nums]); df[cats]=SimpleImputer(strategy='most_frequent').fit_transform(df[cats])

before=df.distance_from_home_km.copy(); df.age=df.age.clip(18,65); df.distance_from_home_km=df.distance_from_home_km.clip(lower=0); print('Cap impossible values for EDA; model copy marks them missing instead.')
model_raw.loc[~model_raw.age.between(18,65),'age']=np.nan; model_raw.loc[model_raw.distance_from_home_km.lt(0),'distance_from_home_km']=np.nan

def parse_date(x):
    for fmt in ['%m/%d/%Y','%Y/%m/%d','%d-%m-%Y','%d-%b-%y','%Y-%m-%d']:
        try: return pd.to_datetime(x,format=fmt)
        except (ValueError,TypeError): pass
    return pd.NaT
for frame in [df,model_raw]: frame['date_of_joining']=frame.date_of_joining.map(parse_date)
print(df.date_of_joining.isna().sum())

df.date_of_joining=df.date_of_joining.fillna(df.date_of_joining.median()); reference=df.date_of_joining.max(); df['days_since_reference']=(reference-df.date_of_joining).dt.days
# Fixed calendar reference for modelling avoids deriving a reference from held-out rows.
model_raw['days_since_reference']=(pd.Timestamp('2026-01-01')-model_raw.date_of_joining).dt.days

df=df.drop(columns='date_of_joining'); model_raw=model_raw.drop(columns='date_of_joining'); df.to_csv(OUT/'hr_cleaned.csv',index=False)

for frame in [df,model_raw]: frame['role_tenure_ratio']=frame.years_in_current_role/(frame.years_at_company+1)

for frame in [df,model_raw]: frame['attrition']=frame.attrition.map({'Yes':1,'No':0}); assert frame.attrition.notna().all()

employee_ids=model_raw.employee_id.copy(); df=df.drop(columns='employee_id'); model_raw=model_raw.drop(columns='employee_id')

targets=['attrition','performance_score_next_year']; X_clf=model_raw.drop(columns=targets+[c for c in ['age','gender','marital_status'] if c in model_raw]); y_clf=model_raw.attrition; num=X_clf.select_dtypes('number').columns.tolist(); cat=X_clf.columns.difference(num).tolist()

X_train_c,X_test_c,y_train_c,y_test_c=train_test_split(X_clf,y_clf,test_size=.2,stratify=y_clf,random_state=SEED); cv=StratifiedKFold(5,shuffle=True,random_state=SEED)

def prep(scale=False):
    steps=[('impute',SimpleImputer(strategy='median'))]
    if scale: steps.append(('scale',StandardScaler()))
    return ColumnTransformer([('num',Pipeline(steps),num),('cat',Pipeline([('impute',SimpleImputer(strategy='most_frequent')),('encode',OneHotEncoder(drop='first',handle_unknown='ignore',sparse_output=False))]),cat)])
def pipe(est,scale=False): return Pipeline([('prep',prep(scale)),('model',est)])
scaler=prep(True); X_train_c_scaled=scaler.fit_transform(X_train_c); X_test_c_scaled=scaler.transform(X_test_c); print('Fit only on training data to avoid leakage.')
cm={}; classifiers={}
def cmetrics(y,p,prob): return {'Accuracy':accuracy_score(y,p),'Precision':precision_score(y,p,zero_division=0),'Recall':recall_score(y,p,zero_division=0),'F1':f1_score(y,p,zero_division=0),'ROC-AUC':roc_auc_score(y,prob)}
def fitc(name,est,scale=False):
    m=pipe(est,scale).fit(X_train_c,y_train_c); classifiers[name]=m; cm[name]=cmetrics(y_test_c,m.predict(X_test_c),m.predict_proba(X_test_c)[:,1]); display(pd.Series(cm[name])); return m
def importance(m,coef=False):
    e=m.named_steps['model']; vals=np.abs(e.coef_[0]) if coef else e.feature_importances_; return pd.Series(vals,index=m.named_steps['prep'].get_feature_names_out()).sort_values(ascending=False)

cs={'Logistic Regression':(LogisticRegression(max_iter=1000),True,{'model__C':[.01,.1,1]}),'Decision Tree':(DecisionTreeClassifier(random_state=42),False,{'model__max_depth':[3,6,10]}),'Random Forest':(RandomForestClassifier(n_estimators=40,random_state=42,n_jobs=2),False,{'model__max_depth':[5,10,None]}),'KNN':(KNeighborsClassifier(),True,{'model__n_neighbors':[5,15,31]}),'Naive Bayes':(GaussianNB(),True,{'model__var_smoothing':[1e-9,1e-5,.01]}),'Balanced Logistic Regression':(LogisticRegression(max_iter=1000,class_weight='balanced'),True,{'model__C':[.01,.1,1]})}
rs={'Linear Regression':(LinearRegression(),True,{'model__fit_intercept':[True,False]}),'Decision Tree':(DecisionTreeRegressor(random_state=42),False,{'model__max_depth':[3,6,10]}),'Random Forest':(RandomForestRegressor(n_estimators=40,random_state=42,n_jobs=2),False,{'model__max_depth':[5,10,None]}),'KNN':(KNeighborsRegressor(),True,{'model__n_neighbors':[5,15,31]})}
yr=model_raw.performance_score_next_year
for kind,models,y,fold,score in [('classification',cs,y_clf,cv,'roc_auc'),('regression',rs,yr,5,'r2')]:
 yt=y.loc[X_train_c.index];yv=y.loc[X_test_c.index];rows=[]
 def metrics(m,t=.5):
  if kind=='classification':
   p=m.predict_proba(X_test_c)[:,1];return cmetrics(yv,p>=t,p)
  p=np.clip(m.predict(X_test_c),0,100);return dict(R2=r2_score(yv,p),RMSE=mean_squared_error(yv,p)**.5,MAE=mean_absolute_error(yv,p))
 for name,(est,scale,grid) in models.items():
  m=pipe(est,scale);v=cross_val_score(m,X_train_c,yt,cv=fold,scoring=score).mean();m.fit(X_train_c,yt);rows.append(dict(Model=name,CV=v,**metrics(m)));print(rows[-1],flush=True)
 best=max(rows,key=lambda r:r['CV'])['Model'];est,scale,grid=models[best];g=GridSearchCV(pipe(est,scale),grid,cv=fold,scoring=score);g.fit(X_train_c,yt);m=g.best_estimator_;rows.append(dict(Model='Tuned '+best,CV=g.best_score_,**metrics(m)));print(g.best_params_,flush=True)
 if kind=='classification':
  oof=cross_val_predict(m,X_train_c,yt,cv=fold,method='predict_proba')[:,1]; candidates=[(t,accuracy_score(yt,oof>=t),recall_score(yt,oof>=t),f1_score(yt,oof>=t)) for t in np.arange(.01,1,.01)]; feasible=[r for r in candidates if r[1]>=.83 and r[2]>=.6];threshold=float(max(feasible or [r for r in candidates if r[2]>=.6] or candidates,key=lambda r:r[3])[0]);rows.append(dict(Model='Tuned + threshold',CV=g.best_score_,**metrics(m,threshold)));prob=m.predict_proba(X_test_c)[:,1];joblib.dump(m,OUT/'attrition_pipeline.pkl');joblib.dump(threshold,OUT/'threshold.pkl')
 else:
  pred=np.clip(m.predict(X_test_c),0,100);joblib.dump(m,OUT/'performance_pipeline.pkl')
 pd.DataFrame(rows).to_csv(OUT/(kind+'_metrics.csv'),index=False);print('FINAL',rows[-1],flush=True)
 imp=permutation_importance(m,X_test_c,yv,scoring=score,n_repeats=2,random_state=42);pd.Series(imp.importances_mean,index=X_test_c.columns).sort_values(ascending=False).to_csv(OUT/(kind+'_importance.csv'))
out=pd.DataFrame({'employee_id':employee_ids.loc[X_test_c.index],'department':X_test_c.department,'actual_attrition':y_test_c,'actual_performance':yr.loc[X_test_c.index],'attrition_probability':prob,'predicted_performance':pred,'retention_priority':(prob>=threshold)&(pred>=75)});out.to_csv(OUT/'retention_predictions.csv',index=False);print('threshold',threshold,'priority',out.retention_priority.sum())
