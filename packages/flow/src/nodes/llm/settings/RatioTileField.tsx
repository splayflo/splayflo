import { RatioTileGroup } from "@splayflo/uikit";
import { ratioTileItem } from "@/nodes/llm/ratioTileItem";
import { FIELD_LABEL_CLASS } from "./fieldLabelClass";

const AUTO = "auto";

/** SegmentedField's contract, drawn as shape tiles for ratio-like options. */
export function RatioTileField(props: {
  label: string;
  /** Contract enums are literal values; Reset owns removing an override. */
  exactOptions?: boolean;
  value: string | undefined;
  options: readonly string[];
  disabled: boolean;
  onChange: (value: string | undefined) => void;
}) {
  // A model that lists "auto" itself would otherwise get two "auto" tiles
  // under one key; the leading tile already stands for it.
  const items = props.exactOptions
    ? props.options.map((option) => ratioTileItem(option))
    : [
        { value: AUTO, label: AUTO },
        ...props.options
          .filter((option) => option !== AUTO)
          .map((option) => ratioTileItem(option)),
      ];
  const active =
    props.value !== undefined && props.options.includes(props.value)
      ? props.value
      : props.exactOptions
        ? ""
        : AUTO;

  return (
    <div className="flex flex-col gap-1.5">
      <span className={FIELD_LABEL_CLASS}>{props.label}</span>
      <RatioTileGroup
        disabled={props.disabled}
        items={items}
        onValueChange={(next) =>
          props.onChange(
            !props.exactOptions && next === AUTO ? undefined : next
          )
        }
        onValueReselect={props.exactOptions ? props.onChange : undefined}
        value={active}
      />
    </div>
  );
}
