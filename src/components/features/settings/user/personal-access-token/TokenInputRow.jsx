'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@iconify/react';
import { useState } from 'react';
import { useToast } from '@/hooks/useToast';
import { copyToClipboard } from '@/utils/copyToClipboard';
import localStyles from './styles.module.css';

/** Token field with generate / copy / reveal actions */
export const TokenInputRow = ({ value, onGenerate, isBusy }) => {
  const [isVisible, setIsVisible] = useState(false);
  const { showSuccess, showError } = useToast();

  const handleCopy = async () => {
    if (await copyToClipboard(value)) showSuccess('Token copied to clipboard!');
    else showError('The token could not be copied. Show it and copy it by hand.');
  };

  return (
    <div className={localStyles.inputRowContainer}>
      <Input 
        type={isVisible ? "text" : "password"} 
        value={value} 
        readOnly 
        className={localStyles.flexInput} 
      />
      <Button 
        variant="secondary" 
        size="sm" 
        onClick={() => setIsVisible(!isVisible)}
        title={isVisible ? "Hide Token" : "Show Token"}
      >
        <Icon icon={isVisible ? "mdi:eye-off" : "mdi:eye"} width={18} />
      </Button>
      <Button 
        variant="secondary" 
        size="sm" 
        onClick={handleCopy}
        disabled={!value}
        title="Copy to clipboard"
      >
        <Icon icon="mdi:content-copy" width={18} />
      </Button>
      <Button variant="cyan" size="sm" onClick={onGenerate} disabled={isBusy}>
        Generate
      </Button>
    </div>
  );
};
