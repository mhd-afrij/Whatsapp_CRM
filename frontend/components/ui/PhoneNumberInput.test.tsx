import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { PhoneNumberInput } from "./PhoneNumberInput";

function ControlledPhone({
  initialValue = "",
  onChangeSpy,
}: {
  initialValue?: string;
  onChangeSpy?: (val: string) => void;
}) {
  const [value, setValue] = React.useState(initialValue);
  return (
    <PhoneNumberInput
      value={value}
      onChange={(next) => {
        setValue(next);
        onChangeSpy?.(next);
      }}
    />
  );
}

describe("PhoneNumberInput", () => {
  it("defaults to Sri Lanka (+94), uses type=tel and autocomplete=tel, strips leading 0, formats as you type, and emits E.164", () => {
    const onChange = jest.fn();
    render(<ControlledPhone onChangeSpy={onChange} />);

    expect(
      screen.getByRole("button", { name: /Sri Lanka \+94/i }),
    ).toBeInTheDocument();

    const input = screen.getByRole("textbox", {
      name: /Phone number/i,
    }) as HTMLInputElement;
    expect(input).toHaveAttribute("type", "tel");
    expect(input).toHaveAttribute("autocomplete", "tel");

    fireEvent.change(input, { target: { value: "0771234567" } });
    expect(input.value).toBe("77 123 4567");
    expect(onChange).toHaveBeenLastCalledWith("+94771234567");
  });

  it("supports searching and selecting a different country code", () => {
    const onChange = jest.fn();
    render(<ControlledPhone onChangeSpy={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /Sri Lanka \+94/i }));
    const search = screen.getByRole("textbox", { name: /Search country/i });
    fireEvent.change(search, { target: { value: "United Kingdom" } });
    fireEvent.click(screen.getByRole("button", { name: /United Kingdom/i }));

    expect(
      screen.getByRole("button", { name: /United Kingdom \+44/i }),
    ).toBeInTheDocument();

    const input = screen.getByRole("textbox", { name: /Phone number/i });
    fireEvent.change(input, { target: { value: "07911123456" } });
    expect(onChange).toHaveBeenLastCalledWith("+447911123456");
  });

  it("shows validation error on blur when number is too short", () => {
    render(<ControlledPhone />);

    const input = screen.getByRole("textbox", { name: /Phone number/i });
    fireEvent.change(input, { target: { value: "7712" } });
    fireEvent.blur(input);

    expect(screen.getByRole("alert")).toHaveTextContent(/at least 9 digits/i);
  });
});
