import { RadioIndicator } from "../../components/ui/RadioIndicator";
import {
  ModelRowContent,
  ChoiceRowContent,
  type ModelRowProps,
  type ChoiceRowProps,
} from "./ThreadSettingsRows.shared";

export function ModelRow(props: ModelRowProps) {
  return <ModelRowContent {...props} minimumHeight={56} />;
}

export function ChoiceRow(props: ChoiceRowProps) {
  return (
    <ChoiceRowContent
      {...props}
      minimumHeight={56}
      leadingSelection={<RadioIndicator selected={props.selected} />}
    />
  );
}
