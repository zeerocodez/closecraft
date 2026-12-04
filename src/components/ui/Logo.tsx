import React from 'react';
import { BrandLogo, type BrandLogoProps, type BrandLogoSpec } from './BrandLogo';

export type LogoProps = BrandLogoProps;

const SPEC: BrandLogoSpec = {
  sizes: {
    full: {
      xs: { height: 20, width: 55 },
      sm: { height: 26, width: 71 },
      md: { height: 32, width: 87 },
      lg: { height: 40, width: 109 },
      xl: { height: 48, width: 131 },
    },
    icon: {
      xs: { height: 18, width: 26 },
      sm: { height: 24, width: 35 },
      md: { height: 32, width: 47 },
      lg: { height: 40, width: 59 },
      xl: { height: 48, width: 70 },
    },
  },
  sources: {
    full: '/images/closecraft-logo.png',
    icon: '/images/closecraft-icon.png',
    fullDark: '/images/closecraft-logo-dark.png',
  },
  defaultAlt: 'Closecraft Logo',
};

export function Logo(props: LogoProps) {
  return <BrandLogo spec={SPEC} {...props} />;
}

export default Logo;
export { DSSLogo, type DSSLogoProps } from './DSSLogo';
