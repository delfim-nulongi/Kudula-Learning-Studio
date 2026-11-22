import React, { useState } from 'react';
import { useApp } from '@/src/stores/appContext';
import type {
  RecoveryRequestResponse,
  RecoveryVerifyResponse,
} from '@/src/types/contracts';
import { AuthSplitLoginScreen } from './screens/AuthSplitLoginScreen';
import { OtpVerificationScreen } from './screens/OtpVerificationScreen';
import { PasswordRecoveryRequestScreen } from './screens/PasswordRecoveryRequestScreen';
import { RegisterAccountScreen } from './screens/RegisterAccountScreen';
import { ResetPasswordScreen } from './screens/ResetPasswordScreen';

/**
 * Orchestrates Kudula F1 Auth & Account Recovery Screens:
 * SCR-02 (Login) <-> SCR-03/SCR-110 (Register) <-> SCR-04 (Recovery) -> SCR-05/SCR-152 (OTP) -> SCR-06 (Reset Password)
 */
export function AuthFlowRouter() {
  const { authScreen, setAuthScreen } = useApp();

  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [activeChallenge, setActiveChallenge] = useState<RecoveryRequestResponse | null>(null);
  const [verifiedChallenge, setVerifiedChallenge] = useState<RecoveryVerifyResponse | null>(null);

  const resetRecoveryStateAndGoLogin = () => {
    setActiveChallenge(null);
    setVerifiedChallenge(null);
    setAuthScreen('login');
  };

  if (authScreen === 'register') {
    return <RegisterAccountScreen onGoLogin={() => setAuthScreen('login')} />;
  }

  if (authScreen === 'recovery-request') {
    return (
      <PasswordRecoveryRequestScreen
        initialIdentifier={recoveryIdentifier}
        onBackToLogin={resetRecoveryStateAndGoLogin}
        onGoRegister={() => setAuthScreen('register')}
        onChallengeCreated={(challenge, identifier) => {
          setRecoveryIdentifier(identifier);
          setActiveChallenge(challenge);
          setVerifiedChallenge(null);
          setAuthScreen('recovery-otp');
        }}
      />
    );
  }

  if (authScreen === 'recovery-otp' && activeChallenge) {
    return (
      <OtpVerificationScreen
        challenge={activeChallenge}
        onBackToLogin={resetRecoveryStateAndGoLogin}
        onEditContact={() => setAuthScreen('recovery-request')}
        onChallengeUpdated={(next) => setActiveChallenge(next)}
        onVerified={(verified) => {
          setVerifiedChallenge(verified);
          setAuthScreen('recovery-reset');
        }}
      />
    );
  }

  if (authScreen === 'recovery-reset' && verifiedChallenge) {
    return (
      <ResetPasswordScreen
        verified={verifiedChallenge}
        onBackToLogin={resetRecoveryStateAndGoLogin}
      />
    );
  }

  // Default: SCR-02 Split Login
  return (
    <AuthSplitLoginScreen
      onGoRegister={() => setAuthScreen('register')}
      onGoRecovery={(prefill) => {
        if (prefill) setRecoveryIdentifier(prefill);
        setAuthScreen('recovery-request');
      }}
    />
  );
}
