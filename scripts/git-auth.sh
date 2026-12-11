#!/bin/sh
# The shared posture package (maciastevin/posture-check) is a private repo. On CI and Vercel, set
# POSTURE_CHECK_TOKEN (a fine-grained GitHub token with read access to that repo's contents) and run this before
# npm ci. Locally you need nothing: your own git sign-in is used.
set -e
if [ -n "$POSTURE_CHECK_TOKEN" ]; then
  auth="https://x-access-token:${POSTURE_CHECK_TOKEN}@github.com/maciastevin/posture-check"
  git config --global url."$auth".insteadOf "ssh://git@github.com/maciastevin/posture-check"
  git config --global --add url."$auth".insteadOf "https://github.com/maciastevin/posture-check"
  git config --global --add url."$auth".insteadOf "git@github.com:maciastevin/posture-check"
fi
