-- GBIF sightings name no pod, so they make one track of their own: a weekly node like
-- path_nodes (>=3 sightings, the one nearest the week's centroid), routed through water by the ETL.
create view geo.gbif_nodes as
with s as (select least(extract(week from observed_at)::int, 52) wk, geom
           from geo.sightings where source = 'gbif'),
w as (select wk, count(*) n, ST_Centroid(ST_Collect(geom)) c from s group by 1)
select w.wk as week, w.n::int as n,
  (select s.geom from s where s.wk = w.wk order by s.geom <-> w.c limit 1) geom
from w where w.n >= 3;

create table geo.track_nodes (
  track text not null,
  seq int not null,
  week float8 not null,
  n int not null,
  inferred boolean not null,
  geom geometry(Point,4326) not null,
  primary key (track, seq)
);
