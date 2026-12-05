create materialized view geo.path_nodes as
with s as (select pod, least(extract(week from observed_at)::int, 52) wk, geom
           from geo.sightings where pod is not null and ecotype = 'SRKW'),
w as (select pod, wk, count(*) n, ST_Centroid(ST_Collect(geom)) c from s group by 1,2)
select w.pod, w.wk as week, w.n,
  (select s.geom from s where s.pod = w.pod and s.wk = w.wk order by s.geom <-> w.c limit 1) geom
from w where w.n >= 3;
