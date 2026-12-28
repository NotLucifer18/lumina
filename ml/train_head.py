import json, numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix
rows=json.load(open('ml/embeddings.json'))
names=['buildings','forest','glacier','mountain','sea','street']
tr=[r for r in rows if r['split']=='train']; te=[r for r in rows if r['split']=='test']
Xtr=np.array([r['emb'] for r in tr]); ytr=np.array([r['label'] for r in tr])
Xte=np.array([r['emb'] for r in te]); yte=np.array([r['label'] for r in te])
for C in [0.1,1,10,100]:
    m=LogisticRegression(C=C,max_iter=2000).fit(Xtr,ytr)
    print('C',C,'train',round(accuracy_score(ytr,m.predict(Xtr)),4),'test',round(accuracy_score(yte,m.predict(Xte)),4))
m=LogisticRegression(C=10,max_iter=2000).fit(Xtr,ytr)
pred=m.predict(Xte)
print(classification_report(yte,pred,target_names=names,digits=3))
print(confusion_matrix(yte,pred))
json.dump({'classes':names,'coef':[[round(float(x),5) for x in row] for row in m.coef_],
 'intercept':[round(float(x),5) for x in m.intercept_],
 'test_accuracy':float(accuracy_score(yte,pred)),'train_n':len(tr),'test_n':len(te)},
 open('ml/scene_head.json','w'))
print('saved ml/scene_head.json')
