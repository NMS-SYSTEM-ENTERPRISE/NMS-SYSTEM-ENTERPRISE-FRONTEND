import { FilterSidebar } from '@/components/ui/filter-sidebar';

// The filters GET /network-monitoring/devices applies: search (IP, name, hostname) and
// status (the latest ping; Unknown: never pinged)
const getFilters = (category) => [
  {
    key: 'search',
    type: 'search',
    label: 'Search',
    placeholder: `Search ${category}...`,
  },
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
    filters={getFilters(category)}
    filterValues={filters}
    // A changed filter goes back to the first page
    onFilterChange={(key, value) => onFilterChange({ ...filters, [key]: value, skip: 0 })}
    onApply={onClose}
    onReset={() => onFilterChange({})}
  />
);

export default CategoryFilterSidebar;
