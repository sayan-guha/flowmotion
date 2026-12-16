import { useContext, useEffect } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { getSharedContext } from './context.js';
import type {
  CalculateMetadataFunction,
  CompositionDefinition,
  ResolvedCompositionMetadata,
} from './types.js';

const ROOT_GLOBAL_KEY = '__FLOWMOTION_ROOT__';

export function registerRoot(RootComponent: ComponentType): void {
  (globalThis as Record<string, unknown>)[ROOT_GLOBAL_KEY] = RootComponent;
}

export function getRegisteredRoot(): ComponentType | null {
  return ((globalThis as Record<string, unknown>)[ROOT_GLOBAL_KEY] as ComponentType | undefined) ?? null;
}

export function clearRegisteredRoot(): void {
  delete (globalThis as Record<string, unknown>)[ROOT_GLOBAL_KEY];
}

interface CollectorContextValue {
  register: (def: CompositionDefinition<any>) => void;
  unregister?: (id: string) => void;
  folderPath: string[];
}

const CollectorContext = getSharedContext<CollectorContextValue | null>('CollectorContext', null);

export interface CompositionCollectorProps {
  onRegister: (def: CompositionDefinition<any>) => void;
  onUnregister?: (id: string) => void;
  children: ReactNode;
}

export function CompositionCollector({
  onRegister,
  onUnregister,
  children,
}: CompositionCollectorProps) {
  return (
    <CollectorContext.Provider
      value={{ register: onRegister, unregister: onUnregister, folderPath: [] }}
    >
      {children}
    </CollectorContext.Provider>
  );
}

export interface FolderProps {
  name: string;
  children: ReactNode;
}

/**
 * Groups compositions inside the Flowmotion Studio sidebar.
 */
export function Folder({ name, children }: FolderProps) {
  const parent = useContext(CollectorContext);
  if (!parent) {
    return <>{children}</>;
  }
  return (
    <CollectorContext.Provider
      value={{
        register: parent.register,
        unregister: parent.unregister,
        folderPath: [...parent.folderPath, name],
      }}
    >
      {children}
    </CollectorContext.Provider>
  );
}

export interface CompositionProps<TProps extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  component: ComponentType<TProps>;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  defaultProps?: TProps;
  calculateMetadata?: CalculateMetadataFunction<TProps>;
}

/**
 * Declares a renderable video composition in a Flowmotion Root component.
 */
export function Composition<TProps extends Record<string, unknown> = Record<string, unknown>>({
  id,
  component,
  width,
  height,
  fps,
  durationInFrames,
  defaultProps,
  calculateMetadata,
}: CompositionProps<TProps>) {
  const collector = useContext(CollectorContext);
  const folderKey = collector ? collector.folderPath.join('\0') : '';

  useEffect(() => {
    if (!collector) {
      return;
    }
    collector.register({
      id,
      component: component as ComponentType<Record<string, unknown>>,
      width,
      height,
      fps,
      durationInFrames,
      defaultProps: (defaultProps ?? {}) as Record<string, unknown>,
      folderPath: collector.folderPath,
      calculateMetadata: calculateMetadata as CalculateMetadataFunction<Record<string, unknown>> | undefined,
    });

    return () => {
      collector.unregister?.(id);
    };
  }, [
    collector,
    id,
    component,
    width,
    height,
    fps,
    durationInFrames,
    defaultProps,
    calculateMetadata,
    folderKey,
  ]);

  return null;
}

/**
 * Resolves a composition's final dimensions, fps, durationInFrames, and merged props,
 * invoking `calculateMetadata` when present.
 */
export async function resolveCompositionMetadata<
  TProps extends Record<string, unknown> = Record<string, unknown>,
>(
  definition: CompositionDefinition<TProps>,
  inputProps?: Partial<TProps>,
  abortSignal?: AbortSignal,
): Promise<ResolvedCompositionMetadata<TProps>> {
  const defaultProps = (definition.defaultProps ?? {}) as TProps;
  const mergedProps = {
    ...defaultProps,
    ...(inputProps ?? {}),
  } as TProps;

  if (!definition.calculateMetadata) {
    return {
      id: definition.id,
      width: definition.width,
      height: definition.height,
      fps: definition.fps,
      durationInFrames: definition.durationInFrames,
      props: mergedProps,
      defaultProps,
      folderPath: definition.folderPath,
    };
  }

  const controller = new AbortController();
  const signal = abortSignal ?? controller.signal;

  const overrides = await definition.calculateMetadata({
    props: mergedProps,
    defaultProps,
    abortSignal: signal,
    compositionId: definition.id,
  });

  return {
    id: definition.id,
    width: overrides.width ?? definition.width,
    height: overrides.height ?? definition.height,
    fps: overrides.fps ?? definition.fps,
    durationInFrames: overrides.durationInFrames ?? definition.durationInFrames,
    props: (overrides.props ?? mergedProps) as TProps,
    defaultProps,
    folderPath: definition.folderPath,
  };
}
