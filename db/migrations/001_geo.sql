create extension if not exists postgis;
create schema if not exists geo;

create table geo.sightings (
  id bigserial primary key,
  source text not null,
  source_id text not null,
  observed_at timestamptz not null,
  ecotype text,
  pod text check (pod in ('J','K','L')),
  count int,
  geom geometry(Point,4326) not null,
  unique (source, source_id)
);
create index sightings_geom_gix on geo.sightings using gist (geom);

create table geo.land (
  id serial primary key,
  geom geometry(MultiPolygon,4326)
);
create index land_geom_gix on geo.land using gist (geom);
