import { useLogos } from '@/hooks/settings/useLogos';
import { snrLogo } from '@/resources/images/logo';

/** For light backgrounds: the own logo of Settings > Rebranding, else the logo of the product. */
export const BrandLogo = ({ width, height }) => {
  const logos = useLogos();
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logos?.login || snrLogo.src}
      alt="Logo"
      width={width}
      height={height}
      style={{ objectFit: 'contain', visibility: logos ? 'visible' : 'hidden' }}
    />
  );
};
