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
  const { user } = useApp();
  const profileType = user?.profileType ?? 'university';

  return (
    <>
      {profileType === 'general_education' && <GeneralEducationOnboarding />}
      {profileType === 'autodidact' && <AutodidactOnboarding />}
      {profileType === 'professional' && <ExecutiveOnboarding />}
      {profileType === 'university' && <UniversityOnboarding />}
      <DocumentReaderModal />
    </>
  );
}
