import React from 'react';
import { BrandLogo, type BrandLogoProps, type BrandLogoSpec } from './BrandLogo';

export type DSSLogoProps = BrandLogoProps;

const SPEC: BrandLogoSpec = {
  sizes: {
    full: {
      xs: { height: 20, width: 53 },
      sm: { height: 28, width: 74 },
      md: { height: 36, width: 95 },
      lg: { height: 44, width: 116 },
      xl: { height: 56, width: 147 },
    },
    icon: {
      xs: { height: 18, width: 26 },
      sm: { height: 24, width: 34 },
      md: { height: 32, width: 45 },
      lg: { height: 40, width: 57 },
      xl: { height: 48, width: 68 },
    },
  },
  sources: {
    full: '/images/dss-logo.png',
    icon: '/images/dss-icon.png',
    fullDark: '/images/dss-logo-dark.png',
  },
  defaultAlt: 'Digital Sales School Logo',
};

export function DSSLogo(props: DSSLogoProps) {
  return <BrandLogo spec={SPEC} {...props} />;
}

export default DSSLogo;
