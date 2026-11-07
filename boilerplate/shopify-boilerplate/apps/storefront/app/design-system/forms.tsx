import {
  Button,
  Checkbox,
  Check,
  DateInput,
  Field,
  FileInput,
  IconButton,
  Radio,
  RadioGroup,
  Range,
  Search,
  SearchInput,
  Select,
  Switch,
  Textarea,
  TextInput,
  X,
} from "@agency/components";
import { useState } from "react";

import { Example, GalleryGrid, GalleryGroup, GallerySection } from "./shared";

const colourOptions = [
  { value: "stone", label: "Stone" },
  { value: "clay", label: "Clay" },
  { value: "ink", label: "Ink" },
  { value: "moss", label: "Moss", disabled: true },
];

function ClearableTextInput({ id }: { id?: string }) {
  const [value, setValue] = useState("ORD-1042");

  return (
    <TextInput
      id={id}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      attached
      endAction={
        <IconButton
          size="xs"
          variant="quiet"
          label="Clear the sample order number"
          onClick={() => setValue("")}
        >
          <X className="size-4" />
        </IconButton>
      }
    />
  );
}

function FileInputDemo() {
  const [files, setFiles] = useState<string[]>([]);

  return (
    <div className="grid gap-2">
      <FileInput
        variant="panel"
        label="Upload a sample document"
        hint="PDF or PNG, up to 5 MB"
        help="Files stay in this browser tab; nothing is uploaded."
        accept=".pdf,image/png"
        multiple
        onFilesChange={(next) => setFiles(next.map((file) => file.name))}
      />
      <p className="text-xs text-[var(--ui-muted-foreground)]" role="status">
        {files.length > 0
          ? `Selected in this demo: ${files.join(", ")}`
          : "No file selected yet."}
      </p>
    </div>
  );
}

function SearchDemo({
  variant,
  loading = false,
}: {
  variant: "bar" | "pill" | "minimal";
  loading?: boolean;
}) {
  const [status, setStatus] = useState<string | null>(null);

  return (
    <SearchInput
      variant={variant}
      size={variant === "pill" ? "lg" : "md"}
      loading={loading}
      label={`Search sample ${variant} catalogue`}
      placeholder="Search sample products"
      defaultValue={variant === "minimal" ? "linen" : ""}
      status={status ?? "Submit to run a local, non-networked demo."}
      onSubmit={(value) =>
        setStatus(
          value.trim()
            ? `Sample results for “${value.trim()}” would load here.`
            : "Enter a sample search term first.",
        )
      }
      suggestions={
        variant === "minimal" ? (
          <ul className="m-0 grid list-none gap-1 p-0 text-sm text-[var(--ui-popover-foreground)]">
            <li className="rounded-[var(--ui-radius-sm)] px-2 py-1 hover:bg-[var(--ui-muted)]">
              linen camp shirt
            </li>
            <li className="rounded-[var(--ui-radius-sm)] px-2 py-1 hover:bg-[var(--ui-muted)]">
              linen throw
            </li>
          </ul>
        ) : undefined
      }
    />
  );
}

export function FormsSection() {
  return (
    <GallerySection
      id="forms"
      title="Forms"
      description="Native controls with shared labels, descriptions, counters, error wiring and validation state. Every example has a programmatic label."
    >
      <GalleryGroup
        id="forms-field"
        title="Field"
        description="The layout wrapper that connects a visible label, guidance and a specific error to one control."
      >
        <GalleryGrid>
          <Example title="Stacked">
            <Field
              label="Sample order note"
              description="Visible to the fictional fulfilment team."
              counter={18}
              counterMax={120}
            >
              <TextInput placeholder="Leave at the side door" />
            </Field>
          </Example>

          <Example title="Error">
            <Field
              label="Contact email"
              required
              state="error"
              error="Enter an email address in the format name@example.com."
            >
              <TextInput type="email" defaultValue="not-an-email" invalid />
            </Field>
          </Example>

          <Example title="Success">
            <Field
              label="Sample discount code"
              state="success"
              description="This fictional code is ready to apply."
            >
              <TextInput defaultValue="SAMPLE-10" success />
            </Field>
          </Example>

          <Example title="Disabled">
            <Field
              label="Warehouse reference"
              state="disabled"
              description="Set automatically for this sample account."
            >
              <TextInput defaultValue="WH-01" disabled />
            </Field>
          </Example>

          <Example title="Horizontal">
            <Field
              variant="horizontal"
              label="Sample region"
              description="Used to group fictional orders."
            >
              <Select
                options={[
                  { value: "north", label: "North" },
                  { value: "south", label: "South" },
                ]}
                defaultValue="north"
              />
            </Field>
          </Example>

          <Example title="Inset with actions">
            <Field
              variant="inset"
              label="Gift message"
              optional
              actions={
                <Button size="sm" variant="ghost">
                  Insert sample wording
                </Button>
              }
            >
              <Textarea rows={3} placeholder="A short, fictional message" />
            </Field>
          </Example>

          <Example title="Inline">
            <Field variant="inline" label="Sample quantity">
              <TextInput type="number" defaultValue={2} min={1} max={10} />
            </Field>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="forms-text-input" title="TextInput">
        <GalleryGrid>
          <Example title="Outline, filled and underline">
            <div className="grid gap-4">
              <Field label="Outline">
                <TextInput placeholder="Outline input" />
              </Field>
              <Field label="Filled">
                <TextInput variant="filled" placeholder="Filled input" />
              </Field>
              <Field label="Underline">
                <TextInput variant="underline" placeholder="Underline input" />
              </Field>
            </div>
          </Example>

          <Example title="Sizes">
            <div className="grid gap-4">
              <Field label="Small">
                <TextInput size="sm" placeholder="Small" />
              </Field>
              <Field label="Medium">
                <TextInput size="md" placeholder="Medium" />
              </Field>
              <Field label="Large">
                <TextInput size="lg" placeholder="Large" />
              </Field>
            </div>
          </Example>

          <Example title="Validation and disabled">
            <div className="grid gap-4">
              <Field label="Invalid" state="error" error="A sample inline error.">
                <TextInput invalid defaultValue="Invalid value" />
              </Field>
              <Field label="Success">
                <TextInput success defaultValue="Accepted value" />
              </Field>
              <Field label="Read only">
                <TextInput readOnly defaultValue="Read-only sample value" />
              </Field>
              <Field label="Disabled">
                <TextInput disabled defaultValue="Disabled sample value" />
              </Field>
            </div>
          </Example>

          <Example title="Icons">
            <div className="grid gap-4">
              <Field label="Search icon">
                <TextInput startIcon={<Search />} placeholder="Search sample orders" />
              </Field>
              <Field label="Accepted icon">
                <TextInput endIcon={<Check />} defaultValue="ORD-1042" />
              </Field>
            </div>
          </Example>

          <Example title="Attached action">
            <Field label="Order number">
              <ClearableTextInput />
            </Field>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="forms-textarea" title="Textarea">
        <GalleryGrid>
          <Example title="Outline with counter">
            <Field label="Sample delivery instructions">
              <Textarea
                defaultValue="Leave the fictional parcel with reception."
                maxLength={140}
                counter
              />
            </Field>
          </Example>

          <Example title="Filled">
            <Field label="Internal note">
              <Textarea
                variant="filled"
                defaultValue="Fictional note for the sample team."
              />
            </Field>
          </Example>

          <Example title="Underline, error and success">
            <div className="grid gap-4">
              <Field label="Underline" state="error" error="Add at least ten characters.">
                <Textarea variant="underline" defaultValue="Too short" />
              </Field>
              <Field label="Accepted note" state="success">
                <Textarea state="success" defaultValue="This sample note is accepted." />
              </Field>
            </div>
          </Example>

          <Example title="Resize and auto-grow">
            <div className="grid gap-4">
              <Field label="Fixed height">
                <Textarea resize="none" rows={3} defaultValue="Resize disabled." />
              </Field>
              <Field label="Auto height">
                <Textarea resize="auto" rows={2} defaultValue="This field grows with its content." />
              </Field>
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="forms-select" title="Select">
        <GalleryGrid>
          <Example title="Outline, filled and underline">
            <div className="grid gap-4">
              <Field label="Outline">
                <Select
                  options={colourOptions}
                  placeholder="Choose a sample colour"
                  defaultValue=""
                  empty
                />
              </Field>
              <Field label="Filled">
                <Select variant="filled" options={colourOptions} defaultValue="stone" />
              </Field>
              <Field label="Underline">
                <Select variant="underline" options={colourOptions} defaultValue="clay" />
              </Field>
            </div>
          </Example>

          <Example title="Sizes">
            <div className="grid gap-4">
              <Field label="Small">
                <Select size="sm" options={colourOptions} defaultValue="stone" />
              </Field>
              <Field label="Medium">
                <Select size="md" options={colourOptions} defaultValue="stone" />
              </Field>
              <Field label="Large">
                <Select size="lg" options={colourOptions} defaultValue="stone" />
              </Field>
            </div>
          </Example>

          <Example title="Validation, disabled and multiple">
            <div className="grid gap-4">
              <Field label="Invalid" state="error" error="Choose a sample option.">
                <Select
                  options={colourOptions}
                  placeholder="Choose a sample colour"
                  defaultValue=""
                  invalid
                />
              </Field>
              <Field label="Disabled">
                <Select options={colourOptions} defaultValue="stone" disabled />
              </Field>
              <Field label="Success">
                <Select options={colourOptions} defaultValue="clay" success />
              </Field>
              <Field label="Multiple" description="Hold the modifier key to select more than one.">
                <Select
                  multiple
                  options={colourOptions}
                  defaultValue={["stone", "clay"]}
                />
              </Field>
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="forms-choice" title="Checkbox, Radio, Switch">
        <GalleryGrid>
          <Example title="Checkbox variants">
            <div className="grid gap-2">
              <Checkbox label="Plain checkbox" defaultChecked />
              <Checkbox
                label="Checkbox with description"
                description="A fictional option for this sample account."
                defaultChecked
              />
              <Checkbox variant="soft" label="Soft checkbox" defaultChecked />
              <Checkbox variant="tile" label="Tile checkbox" defaultChecked />
              <Checkbox size="sm" label="Small checkbox" defaultChecked />
            </div>
          </Example>

          <Example title="Checkbox states">
            <div className="grid gap-2">
              <Checkbox label="Indeterminate" indeterminate />
              <Checkbox label="Invalid" invalid description="Choose this sample option to continue." />
              <Checkbox label="Disabled" disabled defaultChecked />
            </div>
          </Example>

          <Example title="Radio vertical">
            <RadioGroup name="sample-delivery" defaultValue="standard">
              <Radio
                value="standard"
                label="Standard"
                description="Fictional 4–6 day delivery."
              />
              <Radio
                value="express"
                label="Express"
                description="Fictional 1–2 day delivery."
              />
              <Radio value="pickup" label="Collect in store" />
            </RadioGroup>
          </Example>

          <Example title="Radio horizontal and tiles">
            <div className="grid gap-5">
              <RadioGroup
                name="sample-contact"
                orientation="horizontal"
                defaultValue="email"
              >
                <Radio value="email" label="Email" />
                <Radio value="phone" label="Phone" />
                <Radio value="none" label="No preference" />
              </RadioGroup>
              <RadioGroup name="sample-box" defaultValue="monthly">
                <Radio
                  variant="tile"
                  value="monthly"
                  label="Monthly sample box"
                  description="One fictional dispatch each month."
                  price="$24.00"
                />
                <Radio
                  variant="tile"
                  value="annual"
                  label="Annual sample box"
                  description="One fictional dispatch each year."
                  price="$240.00"
                />
                <Radio
                  variant="tile"
                  value="sold-out"
                  label="Limited sample box"
                  state="sold-out"
                  price="Sold out"
                />
              </RadioGroup>
            </div>
          </Example>

          <Example title="Switch variants">
            <div className="grid gap-3">
              <Switch label="Plain switch" defaultChecked />
              <Switch
                variant="row"
                label="Order updates"
                description="Fictional email updates for this sample order."
                defaultChecked
              />
              <Switch
                variant="tile"
                label="Studio pickup"
                description="Show pickup details at checkout in this demo."
              />
              <Switch size="sm" label="Small switch" defaultChecked />
              <Switch label="Disabled switch" disabled defaultChecked />
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="forms-file-range" title="FileInput and Range">
        <GalleryGrid>
          <Example title="FileInput · outline">
            <FileInput
              label="Attach a sample reference"
              help="PNG only, up to 2 MB."
              accept="image/png"
            />
          </Example>

          <Example title="FileInput · minimal and rejected">
            <div className="grid gap-5">
              <FileInput variant="minimal" label="Add a sample file" accept=".pdf" />
              <FileInput
                variant="minimal"
                label="Rejected sample file"
                state="rejected"
                help="This fictional file type is not accepted."
              />
            </div>
          </Example>

          <Example title="FileInput · panel with live selection">
            <FileInputDemo />
          </Example>

          <Example title="FileInput · uploading">
            <FileInput
              variant="panel"
              label="Uploading a sample file"
              hint="This fictional upload is in progress."
              state="uploading"
              help="The drop target announces a busy state."
            />
          </Example>

          <Example title="Range · standard and panel">
            <div className="grid gap-6">
              <Range label="Sample budget" min={0} max={500} defaultValue={180} formatValue={(value) => `$${value}`} />
              <Range
                variant="panel"
                label="Sample weight"
                min={0}
                max={50}
                defaultValue={12}
                help="Fictional shipping weight in kilograms."
                formatValue={(value) => `${value} kg`}
              />
            </div>
          </Example>

          <Example title="Range · minimal, updating and dual">
            <div className="grid gap-6">
              <Range variant="minimal" label="Sample rating filter" defaultValue={4} output={false} />
              <Range label="Recalculating" defaultValue={60} updating />
              <Range
                variant="dual"
                label="Sample price band"
                min={0}
                max={200}
                defaultValue={[40, 160]}
                formatValue={(value) => `$${value}`}
                help="Fictional filter range."
              />
            </div>
          </Example>
        </GalleryGrid>
      </GalleryGroup>

      <GalleryGroup id="forms-dates-search" title="DateInput and SearchInput">
        <GalleryGrid>
          <Example title="DateInput variants">
            <div className="grid gap-4">
              <Field label="Outline">
                <DateInput defaultValue="2026-11-07" />
              </Field>
              <Field label="Filled">
                <DateInput variant="filled" defaultValue="2026-11-07" />
              </Field>
              <Field label="Underline">
                <DateInput variant="underline" defaultValue="2026-11-07" />
              </Field>
            </div>
          </Example>

          <Example title="DateInput states">
            <div className="grid gap-4">
              <Field label="Invalid" state="error" error="Choose a future sample date.">
                <DateInput defaultValue="2026-01-01" invalid />
              </Field>
              <Field label="Success">
                <DateInput defaultValue="2026-12-24" success />
              </Field>
              <Field label="Disabled">
                <DateInput defaultValue="2026-11-07" disabled />
              </Field>
            </div>
          </Example>

          <Example title="SearchInput · bar and pill" contentClassName="grid gap-6">
            <SearchDemo variant="bar" />
            <SearchDemo variant="pill" />
          </Example>

          <Example title="SearchInput · minimal with suggestions" wide>
            <SearchDemo variant="minimal" />
          </Example>

          <Example title="SearchInput · loading" wide>
            <SearchDemo variant="bar" loading />
          </Example>
        </GalleryGrid>
      </GalleryGroup>
    </GallerySection>
  );
}
