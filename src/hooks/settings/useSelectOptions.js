import { useToast } from '@/hooks/useToast';
import { useEffect, useState } from 'react';

/** The items of a settings list as choices of a select, loaded when its form opens. */
export const useSelectOptions = (isOpen, getItems, labelKey = 'name') => {
  const [options, setOptions] = useState([]);
  const { showError } = useToast();

  useEffect(() => {
    if (!isOpen) return;
    getItems({ limit: 500 })
      .then(({ data }) => setOptions(data.items.map((item) => ({ value: item.id, label: item[labelKey] }))))
      .catch((error) => showError(error?.detail || error?.message));
  }, [isOpen, getItems, labelKey, showError]);

  return options;
};
