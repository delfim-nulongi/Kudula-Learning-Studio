import React from 'react';
import { DocumentReaderModal } from '@/src/features/library/DocumentReaderModal';
import { useApp } from '@/src/stores/appContext';
import { AutodidactOnboarding } from './flows/AutodidactOnboarding';
import { ExecutiveOnboarding } from './flows/ExecutiveOnboarding';
import { GeneralEducationOnboarding } from './flows/GeneralEducationOnboarding';
import { UniversityOnboarding } from './flows/UniversityOnboarding';

/**
 * Routes authenticated users to the exact post-registration onboarding flow
 * matching their selected AccountProfileType (general_education, autodidact, university, or professional).
 */
export function OnboardingFlowRouter() {
  const { user, onboardingLaunchNonce } = useApp();
  const profileType = user?.profileType ?? 'university';
  const flowKey = `${user?.id ?? 'anon'}-${profileType}-${onboardingLaunchNonce}`;

  return (
    <>
      {profileType === 'general_education' && <GeneralEducationOnboarding key={flowKey} />}
      {profileType === 'autodidact' && <AutodidactOnboarding key={flowKey} />}
      {profileType === 'professional' && <ExecutiveOnboarding key={flowKey} />}
      {profileType === 'university' && <UniversityOnboarding key={flowKey} />}
      <DocumentReaderModal />
    </>
  );
}
