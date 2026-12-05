import { expect, test } from "vitest";
import { gbifRows, parseCsv, parseEventDate } from "../src/sources/gbif";

const RANGE = { from: new Date("2019-01-01T00:00:00Z"), to: new Date("2025-01-01T00:00:00Z") };
const HEAD = "datasetKey,occurrenceID,decimalLatitude,decimalLongitude,coordinateUncertaintyInMeters,eventDate";
const csv = (...lines: string[]) => [HEAD, ...lines].join("\n");

test("parseCsv handles quotes, doubled quotes, commas and CRLF", () => {
  expect(parseCsv('a,"b,c","say ""hi"""\r\n1,2,3\r\n')).toEqual([
    ["a", "b,c", 'say "hi"'],
    ["1", "2", "3"],
  ]);
});

test("parseEventDate reads dates, zoneless times and ranges", () => {
  expect(parseEventDate("2021-07-04")?.toISOString()).toBe("2021-07-04T12:00:00.000Z");
  expect(parseEventDate("2021-07-04T18:09")?.toISOString()).toBe("2021-07-04T18:09:00.000Z");
  expect(parseEventDate("2021-07-04T18:09:10Z")?.toISOString()).toBe("2021-07-04T18:09:10.000Z");
  expect(parseEventDate("2021-07-04/2021-07-06")?.toISOString()).toBe("2021-07-04T12:00:00.000Z");
  expect(parseEventDate("")).toBeNull();
  expect(parseEventDate("soon")).toBeNull();
});

test("keeps Salish Sea records in range, as gbif with no pod or ecotype", () => {
  const rows = gbifRows(csv("d,id1,48.5,-123.1,30,2021-07-04T18:09"), RANGE);
  expect(rows).toEqual([
    {
      source: "gbif",
      sourceId: "id1",
      observedAt: new Date("2021-07-04T18:09:00Z"),
      ecotype: null,
      pod: null,
      count: null,
      lon: -123.1,
      lat: 48.5,
    },
  ]);
});

test("drops records outside the box, outside the dates, imprecise, or unusable", () => {
  const rows = gbifRows(
    csv(
      "d,far,49.78,-127.4,30,2021-07-04", // west coast of the island
      "d,old,48.5,-123.1,30,2018-07-04",
      "d,late,48.5,-123.1,30,2025-01-01",
      "d,vague,48.5,-123.1,5000,2021-07-04",
      "d,nocoord,,-123.1,30,2021-07-04",
      "d,nodate,48.5,-123.1,30,",
      "d,,48.5,-123.1,30,2021-07-04",
      "d,nounc,48.5,-123.1,,2021-07-04",
    ),
    RANGE,
  );
  expect(rows.map((r) => r.sourceId)).toEqual(["nounc"]);
});

test("a repeated occurrenceID is loaded once", () => {
  const rows = gbifRows(csv("d,id1,48.5,-123.1,30,2021-07-04", "d,id1,48.6,-123.2,30,2021-07-05"), RANGE);
  expect(rows).toHaveLength(1);
  expect(rows[0]?.lat).toBe(48.5);
});

test("a missing column is an error, not silent empty data", () => {
  expect(() => gbifRows("occurrenceID,eventDate\nid1,2021-07-04", RANGE)).toThrow(/decimalLatitude/);
});
