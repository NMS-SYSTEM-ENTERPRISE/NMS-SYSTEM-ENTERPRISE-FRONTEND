import { FilterSidebar } from '@/components/ui/filter-sidebar';

// The status is the latest ping (Unknown: never pinged); the search box is in the header
const FILTERS = [
  {
    key: 'status',
    type: 'select',
    label: 'Status',
    options: [
      { value: '', label: 'All' },
      { value: 'UP', label: 'Up' },
      { value: 'DOWN', label: 'Down' },
      { value: 'UNKNOWN', label: 'Unknown' },
    ],
    placeholder: 'Select status',
  },
];

const CategoryFilterSidebar = ({ isOpen, onClose, category, filters, onFilterChange }) => (
  <FilterSidebar
    isOpen={isOpen}
    onClose={onClose}
    title={`${category} Filters`}
    filters={FILTERS}
    filterValues={filters}
    // A changed filter goes back to the first page
    onFilterChange={(key, value) => onFilterChange({ ...filters, [key]: value, skip: 0 })}
    onApply={onClose}
    onReset={() => onFilterChange({})}
  />
);

export default CategoryFilterSidebar;
