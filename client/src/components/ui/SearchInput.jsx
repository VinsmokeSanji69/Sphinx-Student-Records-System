import Icon from './Icon';
import { IconButton } from './Button';

function SearchInput({ value, onChange, placeholder, label = 'Search' }) {
  return (
    <div className="search-input">
      <Icon name="search" size={19} />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
      {value && (
        <IconButton icon="close" label="Clear search" onClick={() => onChange('')} />
      )}
    </div>
  );
}

export default SearchInput;
