import os, random, csv
import pyarrow.parquet as pq
base='/home/hatch/workspace/projects/lumina/ml'
os.makedirs(base+'/images', exist_ok=True)
t=pq.ParquetFile(base+'/scene.parquet').read()
labels=t.column('label').to_pylist(); images=t.column('image').to_pylist()
random.seed(42)
by={}
for i,l in enumerate(labels): by.setdefault(l,[]).append(i)
rows=[]
for l,idxs in sorted(by.items()):
    random.shuffle(idxs)
    for j,i in enumerate(idxs[:300]):
        split='test' if j>=240 else 'train'
        path=f"{base}/images/{i}.jpg"
        with open(path,'wb') as f: f.write(images[i]['bytes'])
        rows.append((i,l,split,path))
with open(base+'/sample.csv','w',newline='') as f:
    w=csv.writer(f); w.writerow(['id','label','split','path']); w.writerows(rows)
print(len(rows), {l:sum(1 for r in rows if r[1]==l) for l in by})
