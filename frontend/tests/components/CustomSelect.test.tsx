import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CustomSelect, SelectOption } from '@/components/CustomSelect';

const OPTIONS: SelectOption[] = [
  { value: '', label: 'All Fields' },
  { value: 'it', label: 'Information Technology' },
  { value: 'ai', label: 'Data Science & AI' },
];

function Harness({
  initial = '',
  clearable = false,
  onSelect,
}: {
  initial?: string;
  clearable?: boolean;
  onSelect?: (v: string) => void;
}) {
  const [val, setVal] = useState(initial);
  return (
    <div>
      <button type="button">Outside</button>
      <CustomSelect
        value={val}
        onChange={(next) => {
          setVal(next);
          onSelect?.(next);
        }}
        options={OPTIONS}
        clearable={clearable}
        clearLabel="Clear field"
        ariaLabel="Field selector"
      />
    </div>
  );
}

describe('<CustomSelect>', () => {
  it('renders active option label and selects an option on click', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);

    const trigger = screen.getByRole('combobox', { name: 'Field selector' });
    expect(trigger).toHaveTextContent('All Fields');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.click(await screen.findByRole('option', { name: 'Data Science & AI' }));
    expect(onSelect).toHaveBeenCalledWith('ai');
    expect(trigger).toHaveTextContent('Data Science & AI');
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  it('closes on Escape and on outside click', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const trigger = screen.getByRole('combobox', { name: 'Field selector' });
    await user.click(trigger);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    await user.click(trigger);
    expect(await screen.findByRole('listbox')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Outside' }));
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  it('supports keyboard ArrowDown and Enter navigation', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness onSelect={onSelect} />);

    const trigger = screen.getByRole('combobox', { name: 'Field selector' });
    trigger.focus();

    await user.keyboard('{ArrowDown}');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{ArrowDown}{Enter}');
    expect(onSelect).toHaveBeenCalledWith('it');
    expect(trigger).toHaveTextContent('Information Technology');
  });

  it('clears selection in one click when clearable is enabled', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Harness initial="ai" clearable onSelect={onSelect} />);

    const trigger = screen.getByRole('combobox', { name: 'Field selector' });
    expect(trigger).toHaveTextContent('Data Science & AI');

    await user.click(screen.getByRole('button', { name: 'Clear field' }));
    expect(onSelect).toHaveBeenCalledWith('');
    expect(trigger).toHaveTextContent('All Fields');
  });
});
