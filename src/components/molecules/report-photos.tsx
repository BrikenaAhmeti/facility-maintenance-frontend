import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import {
  maxReportPhotos,
  reportPhotoAccept,
  reportPhotosError,
} from "@/features/work-orders/report-form";

const PhotoPreview = ({ file }: { file: File }) => {
  const preview = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const image = preview.current;
    if (!image) return;
    const url = URL.createObjectURL(file);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <img
      ref={preview}
      alt={file.name}
      className="aspect-square w-full rounded-md bg-slate-100 object-cover"
    />
  );
};

export const ReportPhotos = ({
  photos,
  onChange,
}: {
  photos: File[];
  onChange: (files: File[]) => void;
}) => {
  const { t } = useTranslation("work-orders");
  const id = useId();
  const [error, setError] = useState<ReturnType<typeof reportPhotosError>>();

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    const next = [...photos, ...files];
    const invalid = reportPhotosError(next);
    setError(invalid);
    if (!invalid) onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <input
          id={id}
          type="file"
          className="peer sr-only"
          multiple
          accept={reportPhotoAccept}
          disabled={photos.length >= maxReportPhotos}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
          onChange={choose}
        />
        <label
          htmlFor={id}
          className="inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-slate-500 bg-white px-3 text-sm font-semibold hover:bg-slate-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-700 peer-disabled:cursor-not-allowed peer-disabled:opacity-60"
        >
          {t("report.photos.choose")}
        </label>
        <p id={`${id}-hint`} className="text-sm text-slate-600">
          {t("report.photos.hint")}
        </p>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-700">
          {t(`report.photos.errors.${error}`)}
        </p>
      )}
      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {photos.map((file, index) => (
            <li
              key={`${file.name}:${file.lastModified}:${index}`}
              className="min-w-0 space-y-2 rounded-lg border border-slate-200 p-2"
            >
              <PhotoPreview file={file} />
              <p title={file.name} className="truncate text-sm text-slate-700">
                {file.name}
              </p>
              <Button
                size="sm"
                variant="secondary"
                aria-label={t("report.photos.removeNamed", { name: file.name })}
                onClick={() => {
                  setError(undefined);
                  onChange(
                    photos.filter((_, photoIndex) => photoIndex !== index),
                  );
                }}
              >
                {t("report.photos.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
