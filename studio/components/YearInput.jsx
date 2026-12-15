import React from "react";
import { Select, Stack, Text } from "@sanity/ui";
import { set, unset } from "sanity";
import { isValidYear, yearChoices } from "../../shared/year.mjs";

export default function YearInput({ value, onChange, readOnly, elementProps }) {
  const valid = isValidYear(value);
  const choices = yearChoices();
  return (
    <Stack space={3}>
      <Select
        {...elementProps}
        disabled={Boolean(readOnly || elementProps?.disabled)}
        aria-invalid={!valid || elementProps?.["aria-invalid"] || undefined}
        value={valid ? value ?? "" : "invalid"}
        onChange={(event) => {
          const next = event.currentTarget.value;
          if (next === "invalid") return;
          onChange(next === "" ? unset() : set(Number(next)));
        }}
      >
        {!valid && <option value="invalid" disabled>Invalid saved year: {String(value)} — choose a year</option>}
        <option value="">Not specified / not applicable</option>
        <optgroup label="Current and past years">
          {choices.past.map((year) => <option key={year} value={year}>{year}</option>)}
        </optgroup>
        <optgroup label="Future years">
          {choices.future.map((year) => <option key={year} value={year}>{year}</option>)}
        </optgroup>
      </Select>
      <Text size={1} muted>
        {valid ? "Choose the examination or publication year. Leave undated exercises blank."
          : "Correct this saved value by choosing a four-digit year, or clear it if the resource is undated."}
      </Text>
    </Stack>
  );
}
