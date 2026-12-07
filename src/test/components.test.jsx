import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DataTable } from '../components/ui/DataTable';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';

describe('Reusable AURA Admin UI components', () => {
  it('renders DataTable search filtering and empty state cleanly', () => {
    const rows = [
      { id: '1', name: 'Fluted Ceramic Vase', sku: 'AURA-001' },
      { id: '2', name: 'Terracotta Planter', sku: 'AURA-002' },
    ];
    const columns = [
      { key: 'name', label: 'Product', sortable: true },
      { key: 'sku', label: 'SKU' },
    ];

    render(
      <DataTable
        columns={columns}
        rows={rows}
        searchPlaceholder="Search items"
        searchKeys={['name', 'sku']}
        emptyTitle="Nothing matched"
      />
    );

    expect(screen.getByText('Fluted Ceramic Vase')).toBeInTheDocument();
    expect(screen.getByText('Terracotta Planter')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Search items');
    fireEvent.change(searchInput, { target: { value: 'Terracotta' } });

    expect(screen.queryByText('Fluted Ceramic Vase')).not.toBeInTheDocument();
    expect(screen.getByText('Terracotta Planter')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'NonExistent' } });
    expect(screen.getByText('Nothing matched')).toBeInTheDocument();
  });

  it('disables Button when loading and fires click when ready', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button onClick={onClick} loading>
        Save
      </Button>
    );
    const btn = screen.getByRole('button', { name: /save/i });
    expect(btn).toBeDisabled();
    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();

    rerender(<Button onClick={onClick}>Save</Button>);
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders Badge text and semantic status', () => {
    render(<Badge status="pending">pending</Badge>);
    expect(screen.getByText('pending')).toBeInTheDocument();
  });
});
