$payload = [Console]::In.ReadToEnd() | ConvertFrom-Json
$commandText = [string]$payload.tool_input.command
if ($commandText -like '*--env prod*' -or $commandText -like '*prod.db*') {
  [Console]::Error.WriteLine('Zablokowano operację na środowisku chronionym.')
  exit 2
}
exit 0
